import type { Metadata } from "next";
import { AppShell } from "@/components/app/shell";
import { PLANS } from "@/lib/billing/plans";
import type { NotificationRow } from "@/lib/domain";
import { isSupabaseConfigured } from "@/lib/env";
import { formatDate, isoDate } from "@/lib/utils";
import { requireWorkspace, usageThisMonth, type Subscription } from "@/lib/workspace";

export const metadata: Metadata = { title: { default: "Overview", template: "%s · Growth OS" }, robots: { index: false } };

function billingNotice(sub: Subscription): { text: string; tone: "warning" | "info" } | null {
  if (sub.status === "past_due" || sub.payment_failed_at) return { text: "Your last payment failed. Update your payment method to keep your plan.", tone: "warning" };
  if (sub.status === "trialing" && sub.trial_ends_at) return { text: `Your free trial ends on ${formatDate(sub.trial_ends_at)}.`, tone: "info" };
  if (sub.cancel_at_period_end && sub.current_period_end) return { text: `Your plan ends on ${formatDate(sub.current_period_end)}, and this workspace then moves to Free.`, tone: "info" };
  return null;
}

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const ctx = await requireWorkspace();
  const [usage, notifications, dueTasks] = await Promise.all([
    usageThisMonth(ctx.workspace.id),
    ctx.db.select<NotificationRow>("notifications", {
      where: { workspace_id: ctx.workspace.id },
      order: [{ column: "created_at", ascending: false }],
      limit: 15,
    }),
    ctx.db.select<{ status: string }>("tasks", {
      where: { workspace_id: ctx.workspace.id, due_date: { lte: isoDate() }, status: { neq: "done" } },
      columns: ["status"],
    }),
  ]);
  const plan = PLANS[ctx.plan];
  return (
    <AppShell
      user={{ email: ctx.user.email, fullName: ctx.user.fullName }}
      workspace={{ id: ctx.workspace.id, name: ctx.workspace.name }}
      workspaces={ctx.workspaces.map((w) => ({ id: w.id, name: w.name }))}
      planName={plan.name}
      credits={{ used: usage.credits, total: plan.creditsPerMonth }}
      notifications={notifications}
      overdueTasks={dueTasks.length}
      localMode={!isSupabaseConfigured}
      viewOnly={ctx.role === "viewer"}
      billingNotice={billingNotice(ctx.subscription)}
    >
      {children}
    </AppShell>
  );
}
