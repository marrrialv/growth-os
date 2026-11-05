"use server";

import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getSessionUser } from "@/lib/auth";
import { PLANS, type PlanId } from "@/lib/billing/plans";
import { getAdminDb, getUserDb, type Db } from "@/lib/db";
import { BUSINESS_MODELS, STAGES, type BusinessProfile } from "@/lib/domain";
import { releaseWorkspaceResources } from "@/lib/workspace-cleanup";
import { validatePublicUrl } from "@/lib/web/safe-fetch";
import { syncProfileKnowledge } from "@/lib/knowledge";
import { ActionError, WORKSPACE_COOKIE, listWorkspaces, logActivity, workspaceForAction } from "@/lib/workspace";
import { type ActionResult, safely } from "./result";

async function setActiveWorkspace(id: string) {
  (await cookies()).set(WORKSPACE_COOKIE, id, { httpOnly: true, sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 * 365 });
}

const Website = z.string().trim().max(500).transform((value, ctx) => {
  if (!value) return null;
  try {
    return validatePublicUrl(value).toString();
  } catch (error) {
    ctx.addIssue({ code: "custom", message: (error as Error).message });
    return z.NEVER;
  }
});

const modelIds = BUSINESS_MODELS.map((m) => m.id) as [string, ...string[]];
const stageIds = STAGES.map((s) => s.id) as [string, ...string[]];

const BusinessInput = z.object({
  name: z.string().trim().min(1, "Enter your business name.").max(120),
  website_url: Website,
  business_model: z.enum(modelIds),
  description: z.string().trim().max(2000).default(""),
  products: z.string().trim().max(2000).default(""),
  target_audience: z.string().trim().max(1000).default(""),
  main_goal: z.string().trim().max(500).default(""),
  stage: z.enum(stageIds).default("early"),
  marketing_experience: z.enum(["beginner", "experienced"]).default("experienced"),
  challenges: z.array(z.string().trim().max(100)).max(12).default([]),
  performance_notes: z.string().trim().max(2000).default(""),
  model_answers: z.record(z.string().max(60), z.string().trim().max(500)).default({}),
  positioning: z.string().trim().max(1000).optional(),
});

/** The most workspaces this user may own, based on their best plan. */
async function workspaceAllowance(db: Db, userId: string) {
  const { memberships } = await listWorkspaces(db, userId);
  const ids = memberships.filter((m) => m.role === "owner").map((m) => m.workspace_id);
  if (!ids.length) return { owned: 0, max: PLANS.free.maxWorkspaces };
  const subs = await db.select<{ plan: PlanId }>("subscriptions", { where: { workspace_id: ids } });
  return { owned: ids.length, max: Math.max(...subs.map((s) => PLANS[s.plan].maxWorkspaces), PLANS.free.maxWorkspaces) };
}

export async function completeOnboarding(raw: unknown): Promise<ActionResult<{ workspaceId: string }>> {
  const result = await safely(async () => {
    const user = await getSessionUser();
    if (!user) throw new ActionError("Please sign in again.");
    const input = BusinessInput.parse(raw);
    const db = await getUserDb(user.id);
    const allowance = await workspaceAllowance(db, user.id);
    if (allowance.owned >= allowance.max) {
      throw new ActionError(`Your plan allows ${allowance.max} workspace${allowance.max > 1 ? "s" : ""}. Upgrade to add more.`);
    }
    const workspaceId = await getAdminDb().rpc<string>("create_workspace", { p_name: input.name, p_owner: user.id });
    await db.insert("business_profiles", { ...input, workspace_id: workspaceId, positioning: input.positioning ?? "" });
    const [created] = await db.select<BusinessProfile>("business_profiles", { where: { workspace_id: workspaceId }, limit: 1 });
    if (created) await syncProfileKnowledge(db, created, user.id);
    await setActiveWorkspace(workspaceId);
    return { workspaceId };
  });
  if (result.ok) redirect("/onboarding/welcome");
  return result;
}

export async function switchWorkspace(id: string): Promise<ActionResult> {
  return safely(async () => {
    const ctx = await workspaceForAction("read");
    if (!ctx.workspaces.some((w) => w.id === id)) throw new ActionError("You don't have access to that workspace.");
    await setActiveWorkspace(id);
    revalidatePath("/app", "layout");
    return undefined;
  });
}

export async function canCreateWorkspace(): Promise<ActionResult<{ allowed: boolean; max: number }>> {
  return safely(async () => {
    const ctx = await workspaceForAction("read");
    const { owned, max } = await workspaceAllowance(ctx.db, ctx.user.id);
    return { allowed: owned < max, max };
  });
}

export async function updateBusiness(raw: unknown): Promise<ActionResult> {
  return safely(async () => {
    const ctx = await workspaceForAction();
    const input = BusinessInput.parse(raw);
    const [updated] = await ctx.db.update<BusinessProfile>("business_profiles", { workspace_id: ctx.workspace.id }, input);
    if (updated) await syncProfileKnowledge(ctx.db, updated, ctx.user.id);
    await logActivity(ctx, { action: "updated", summary: "updated the business profile", href: "/app/settings?tab=business" });
    revalidatePath("/app", "layout");
    return undefined;
  });
}

export async function renameWorkspace(name: string): Promise<ActionResult> {
  return safely(async () => {
    const ctx = await workspaceForAction();
    const parsed = z.string().trim().min(1, "Enter a name.").max(120).parse(name);
    const rows = await ctx.db.update("workspaces", { id: ctx.workspace.id }, { name: parsed });
    if (!rows.length) throw new ActionError("Only owners and admins can rename the workspace.");
    revalidatePath("/app", "layout");
    return undefined;
  });
}

export async function deleteWorkspace(): Promise<ActionResult<{ remaining: number }>> {
  return safely(async () => {
    const ctx = await workspaceForAction();
    if (ctx.role !== "owner") throw new ActionError("Only the owner can delete a workspace.");
    // Stop billing and remove stored files first. Database rows go with the workspace.
    await releaseWorkspaceResources(ctx.workspace.id);
    await ctx.db.remove("workspaces", { id: ctx.workspace.id });
    (await cookies()).delete(WORKSPACE_COOKIE);
    return { remaining: ctx.workspaces.length - 1 };
  });
}

export async function removeMember(userId: string): Promise<ActionResult> {
  return safely(async () => {
    const ctx = await workspaceForAction("read");
    const target = z.string().uuid().parse(userId);
    const leaving = target === ctx.user.id;
    if (!leaving && !["owner", "admin"].includes(ctx.role)) throw new ActionError("Only owners and admins can remove people.");
    const admin = getAdminDb();
    const member = await admin.one<{ role: string }>("workspace_members", { workspace_id: ctx.workspace.id, user_id: target });
    if (member?.role === "owner") throw new ActionError("The owner can't be removed from the workspace.");
    await admin.remove("workspace_members", { workspace_id: ctx.workspace.id, user_id: target });
    await admin.update("tasks", { workspace_id: ctx.workspace.id, assignee_id: target }, { assignee_id: null });
    await logActivity(ctx, { action: "removed", summary: leaving ? "left the workspace" : "removed a member", href: "/app/settings?tab=workspace" });
    revalidatePath("/app/settings");
    return undefined;
  });
}
