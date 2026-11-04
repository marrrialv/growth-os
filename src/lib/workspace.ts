import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { getSessionUser, type SessionUser } from "@/lib/auth";
import { getAdminDb, getUserDb, type Db } from "@/lib/db";
import type { BusinessProfile } from "@/lib/domain";
import type { PlanId } from "@/lib/billing/plans";
import { isoDate } from "@/lib/utils";

export const WORKSPACE_COOKIE = "gos_ws";

export type Workspace = { id: string; name: string; owner_id: string };
export type Subscription = {
  plan: PlanId;
  status: string;
  stripe_customer_id: string | null;
  stripe_subscription_id: string | null;
  current_period_end: string | null;
  cancel_at_period_end: boolean;
};

export type WorkspaceContext = {
  user: SessionUser;
  db: Db;
  workspace: Workspace;
  role: "owner" | "admin" | "member";
  workspaces: Workspace[];
  business: BusinessProfile | null;
  subscription: Subscription;
  plan: PlanId;
};

export async function listWorkspaces(db: Db, userId: string) {
  const memberships = await db.select<{ workspace_id: string; role: string }>("workspace_members", {
    where: { user_id: userId },
    order: [{ column: "created_at" }],
  });
  if (!memberships.length) return { memberships, workspaces: [] as Workspace[] };
  const rows = await db.select<Workspace>("workspaces", {
    where: { id: memberships.map((m) => m.workspace_id) },
  });
  const byId = new Map(rows.map((w) => [w.id, w]));
  const workspaces = memberships.map((m) => byId.get(m.workspace_id)).filter(Boolean) as Workspace[];
  return { memberships, workspaces };
}

/**
 * Loads the signed-in user's active workspace. Returns null when not signed in or
 * when the user has no workspace yet; pages use requireWorkspace, routes handle null.
 */
export const loadWorkspaceContext = cache(async (): Promise<WorkspaceContext | "no-user" | "no-workspace"> => {
  const user = await getSessionUser();
  if (!user) return "no-user";
  const db = await getUserDb(user.id);
  const { memberships, workspaces } = await listWorkspaces(db, user.id);
  if (!workspaces.length) return "no-workspace";

  const preferred = (await cookies()).get(WORKSPACE_COOKIE)?.value;
  // The cookie is only a preference: it must match a membership the database returned.
  const workspace = workspaces.find((w) => w.id === preferred) ?? workspaces[0];
  const role = memberships.find((m) => m.workspace_id === workspace.id)?.role as WorkspaceContext["role"];
  const [business, subscription] = await Promise.all([
    db.one<BusinessProfile>("business_profiles", { workspace_id: workspace.id }),
    db.one<Subscription>("subscriptions", { workspace_id: workspace.id }),
  ]);
  const sub: Subscription = subscription ?? {
    plan: "free",
    status: "active",
    stripe_customer_id: null,
    stripe_subscription_id: null,
    current_period_end: null,
    cancel_at_period_end: false,
  };
  const active = sub.status === "active" || sub.status === "trialing" || sub.status === "past_due";
  return {
    user,
    db,
    workspace,
    role,
    workspaces,
    business,
    subscription: sub,
    plan: active ? sub.plan : "free",
  };
});

/** For pages: redirects to login or onboarding when there is nothing to show. */
export async function requireWorkspace(): Promise<WorkspaceContext> {
  const ctx = await loadWorkspaceContext();
  if (ctx === "no-user") redirect("/login");
  if (ctx === "no-workspace" || !ctx.business) redirect("/onboarding");
  return ctx;
}

/** For server actions and route handlers: throws instead of redirecting. */
export async function workspaceForAction(): Promise<WorkspaceContext> {
  const ctx = await loadWorkspaceContext();
  if (ctx === "no-user") throw new ActionError("Please sign in again.");
  if (ctx === "no-workspace") throw new ActionError("Create a workspace first.");
  return ctx;
}

export class ActionError extends Error {}

export function currentPeriodMonth(now = new Date()) {
  return isoDate(new Date(now.getFullYear(), now.getMonth(), 1));
}

export async function usageThisMonth(workspaceId: string) {
  // Read with the admin handle: the ledger is server-owned, and this is always scoped by a verified workspace id.
  const rows = await getAdminDb().select<{ credits: number; workflow: string }>("usage_ledger", {
    where: { workspace_id: workspaceId, period_month: currentPeriodMonth() },
    columns: ["credits", "workflow"],
  });
  return {
    credits: rows.reduce((sum, r) => sum + r.credits, 0),
    audits: rows.filter((r) => r.workflow === "website_audit" && r.credits > 0).length,
    rows,
  };
}

export async function notify(
  workspaceId: string,
  notification: { title: string; body?: string; href?: string; kind?: string; userId?: string },
) {
  await getAdminDb().insert("notifications", {
    workspace_id: workspaceId,
    user_id: notification.userId ?? null,
    kind: notification.kind ?? "info",
    title: notification.title,
    body: notification.body ?? "",
    href: notification.href ?? null,
  });
}
