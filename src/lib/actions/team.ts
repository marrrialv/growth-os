"use server";

import { createHash, randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getSessionUser } from "@/lib/auth";
import { PLANS } from "@/lib/billing/plans";
import { getAdminDb, getUserDb } from "@/lib/db";
import { publicEnv } from "@/lib/env";
import { sendEmail } from "@/lib/email";
import { allowRequest } from "@/lib/rate-limit";
import { ActionError, WORKSPACE_COOKIE, logActivity, notify, workspaceForAction } from "@/lib/workspace";
import { type ActionResult, safely } from "./result";

const Id = z.string().uuid();
const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

const InviteRole = z.enum(["admin", "manager", "member", "viewer"]);

/** Creates an invitation. Only a hash of the token is stored, so the link can't be recovered from the database. */
export async function createInvite(emailInput: string, roleInput: string): Promise<ActionResult<{ link: string; emailed: boolean }>> {
  return safely(async () => {
    const ctx = await workspaceForAction("admin");
    const email = z.string().trim().toLowerCase().email("Enter a valid email address.").parse(emailInput);
    const role = InviteRole.parse(roleInput);
    if (!(await allowRequest(`invite:${ctx.workspace.id}`, 30, 3600))) throw new ActionError("That's a lot of invitations. Please wait a while.");
    const admin = getAdminDb();
    const [members, pending] = await Promise.all([
      admin.select("workspace_members", { where: { workspace_id: ctx.workspace.id }, columns: ["user_id"] }),
      admin.select<{ email: string; expires_at: string }>("workspace_invites", { where: { workspace_id: ctx.workspace.id, accepted_at: null } }),
    ]);
    const live = pending.filter((p) => new Date(p.expires_at).getTime() > Date.now());
    const limit = PLANS[ctx.plan].maxMembers;
    if (members.length + live.length >= limit) throw new ActionError(`Your plan allows ${limit} ${limit === 1 ? "person" : "people"} in a workspace. Upgrade to add more.`);

    const token = randomBytes(32).toString("base64url");
    await admin.remove("workspace_invites", { workspace_id: ctx.workspace.id, email, accepted_at: null });
    await admin.insert("workspace_invites", {
      workspace_id: ctx.workspace.id,
      email,
      role,
      token_hash: hashToken(token),
      invited_by: ctx.user.id,
      expires_at: new Date(Date.now() + 7 * 86400_000).toISOString(),
    });
    const link = `${publicEnv.appUrl}/invite/${token}`;
    await sendEmail({
      to: email,
      subject: `${ctx.user.fullName || ctx.user.email} invited you to ${ctx.workspace.name} on Growth OS`,
      text: `You've been invited to join ${ctx.workspace.name} on Growth OS.\n\nAccept the invitation (valid for 7 days):\n${link}`,
    });
    await logActivity(ctx, { action: "invited", summary: `invited ${email} as ${role}`, entityType: "invite", href: "/app/settings?tab=workspace" });
    revalidatePath("/app/settings");
    return { link, emailed: Boolean(process.env.RESEND_API_KEY) };
  });
}

export async function revokeInvite(id: string): Promise<ActionResult> {
  return safely(async () => {
    const ctx = await workspaceForAction("admin");
    await getAdminDb().remove("workspace_invites", { id: Id.parse(id), workspace_id: ctx.workspace.id });
    revalidatePath("/app/settings");
    return undefined;
  });
}

/** Accepts an invitation for the signed-in user. The account's email must match the invited address. */
export async function acceptInvite(token: string): Promise<ActionResult<{ workspaceId: string }>> {
  return safely(async () => {
    const user = await getSessionUser();
    if (!user) throw new ActionError("Please sign in first.");
    const admin = getAdminDb();
    const invite = await admin.one<{ id: string; workspace_id: string; email: string; role: string; expires_at: string; accepted_at: string | null }>("workspace_invites", { token_hash: hashToken(z.string().min(20).max(200).parse(token)) });
    if (!invite || invite.accepted_at || new Date(invite.expires_at).getTime() < Date.now()) throw new ActionError("This invitation has expired or was already used. Ask for a new one.");
    if (invite.email.toLowerCase() !== user.email.toLowerCase()) throw new ActionError(`This invitation was sent to ${invite.email}. Sign in with that email to accept it.`);
    // Someone already in the workspace keeps their role, so an old invite can't demote an owner.
    await admin.insertIfAbsent("workspace_members", { workspace_id: invite.workspace_id, user_id: user.id, role: invite.role }, "workspace_id,user_id");
    await admin.update("workspace_invites", { id: invite.id }, { accepted_at: new Date().toISOString() });
    await admin.insert("activity_log", { workspace_id: invite.workspace_id, actor_id: user.id, actor_label: user.fullName || user.email, action: "joined", summary: `joined the workspace as ${invite.role}` });
    (await cookies()).set(WORKSPACE_COOKIE, invite.workspace_id, { httpOnly: true, sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 * 365 });
    return { workspaceId: invite.workspace_id };
  });
}

export async function changeMemberRole(userId: string, roleInput: string): Promise<ActionResult> {
  return safely(async () => {
    const ctx = await workspaceForAction("admin");
    const role = InviteRole.parse(roleInput);
    const rows = await ctx.db.update("workspace_members", { workspace_id: ctx.workspace.id, user_id: Id.parse(userId), role: { neq: "owner" } }, { role });
    if (!rows.length) throw new ActionError("You can't change that person's role.");
    await logActivity(ctx, { action: "role_changed", summary: `changed a member's role to ${role}`, href: "/app/settings?tab=workspace" });
    revalidatePath("/app/settings");
    return undefined;
  });
}

// Comments -----------------------------------------------------------------------

const ENTITY_TYPES = ["task", "project", "experiment", "campaign", "asset", "audit", "decision"] as const;

export async function addComment(entityType: string, entityId: string, bodyInput: string): Promise<ActionResult<{ id: string; author_label: string; body: string; created_at: string; author_id: string }>> {
  return safely(async () => {
    const ctx = await workspaceForAction();
    const body = z.string().trim().min(1, "Write a comment.").max(4000).parse(bodyInput);
    const type = z.enum(ENTITY_TYPES).parse(entityType);
    const id = Id.parse(entityId);
    const label = ctx.user.fullName || ctx.user.email;
    const [row] = await ctx.db.insert<{ id: string; author_label: string; body: string; created_at: string; author_id: string }>("comments", {
      workspace_id: ctx.workspace.id,
      entity_type: type,
      entity_id: id,
      author_id: ctx.user.id,
      author_label: label,
      body,
    });
    await logActivity(ctx, { action: "commented", summary: `commented on a ${type}`, entityType: type, entityId: id });
    if (type === "task") {
      const task = await ctx.db.one<{ assignee_id: string | null; title: string }>("tasks", { id, workspace_id: ctx.workspace.id });
      if (task?.assignee_id && task.assignee_id !== ctx.user.id) {
        await notify(ctx.workspace.id, { userId: task.assignee_id, title: `${label} commented on "${task.title}"`, body, href: "/app/tasks", kind: "comment" });
      }
    }
    return row;
  });
}

export async function listComments(entityType: string, entityId: string) {
  return safely(async () => {
    const ctx = await workspaceForAction("read");
    return ctx.db.select<{ id: string; author_id: string | null; author_label: string; body: string; created_at: string }>("comments", {
      where: { workspace_id: ctx.workspace.id, entity_type: z.enum(ENTITY_TYPES).parse(entityType), entity_id: Id.parse(entityId) },
      order: [{ column: "created_at" }],
      limit: 200,
    });
  });
}

// Shared reports -----------------------------------------------------------------

export async function createShareLink(entityType: "audit" | "competitor_report" | "asset", entityId: string): Promise<ActionResult<{ link: string }>> {
  return safely(async () => {
    const ctx = await workspaceForAction();
    const type = z.enum(["audit", "competitor_report", "asset"]).parse(entityType);
    const id = Id.parse(entityId);
    const table = type === "audit" ? "audits" : type === "competitor_report" ? "competitor_reports" : "generated_assets";
    if (!(await ctx.db.one(table, { id, workspace_id: ctx.workspace.id }))) throw new ActionError("That report wasn't found.");
    const token = randomBytes(24).toString("base64url");
    await ctx.db.insert("report_shares", {
      workspace_id: ctx.workspace.id,
      entity_type: type,
      entity_id: id,
      token_hash: hashToken(token),
      created_by: ctx.user.id,
      expires_at: new Date(Date.now() + 30 * 86400_000).toISOString(),
    });
    await logActivity(ctx, { action: "shared", summary: `created a read-only share link for a ${type.replace("_", " ")}`, entityType: type, entityId: id });
    return { link: `${publicEnv.appUrl}/share/${token}` };
  });
}

export async function revokeShareLinks(entityType: string, entityId: string): Promise<ActionResult> {
  return safely(async () => {
    const ctx = await workspaceForAction();
    await ctx.db.update("report_shares", { workspace_id: ctx.workspace.id, entity_type: z.string().max(30).parse(entityType), entity_id: Id.parse(entityId), revoked_at: null }, { revoked_at: new Date().toISOString() });
    return undefined;
  });
}

/** Read for the people who can see this workspace. */
export async function loadMembers() {
  const user = await getSessionUser();
  if (!user) return [];
  const ctx = await workspaceForAction("read");
  const db = await getUserDb(user.id);
  const members = await db.select<{ user_id: string; role: string }>("workspace_members", { where: { workspace_id: ctx.workspace.id } });
  const profiles = await db.select<{ id: string; full_name: string; email: string }>("profiles", { where: { id: members.map((m) => m.user_id) }, columns: ["id", "full_name", "email"] });
  return members.map((m) => {
    const profile = profiles.find((p) => p.id === m.user_id);
    return { id: m.user_id, role: m.role, name: profile?.full_name || profile?.email || "Unknown" };
  });
}
