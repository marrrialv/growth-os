import type { Metadata } from "next";
import { PageHeader } from "@/components/app/primitives";
import { PortfolioTable } from "@/components/app/portfolio-table";
import { PLANS, type PlanId } from "@/lib/billing/plans";
import { isoDate } from "@/lib/utils";
import { requireWorkspace } from "@/lib/workspace";

export const metadata: Metadata = { title: "All workspaces" };

/** For agencies and anyone running several businesses. Each query runs under RLS, so only their own workspaces appear. */
export default async function PortfolioPage() {
  const { db, workspaces } = await requireWorkspace();
  const today = isoDate();
  const rows = await Promise.all(
    workspaces.map(async (w) => {
      const [open, recs, sub, activity] = await Promise.all([
        db.select<{ due_date: string | null }>("tasks", { where: { workspace_id: w.id, status: { neq: "done" } }, columns: ["due_date"] }),
        db.select("recommendations", { where: { workspace_id: w.id, status: "open" }, columns: ["id"] }),
        db.one<{ plan: PlanId }>("subscriptions", { workspace_id: w.id }),
        db.select<{ created_at: string }>("activity_log", { where: { workspace_id: w.id }, order: [{ column: "created_at", ascending: false }], limit: 1, columns: ["created_at"] }),
      ]);
      return {
        id: w.id,
        name: w.name,
        plan: PLANS[sub?.plan ?? "free"].name,
        openTasks: open.length,
        overdue: open.filter((t) => t.due_date && t.due_date < today).length,
        recommendations: recs.length,
        lastActivity: activity[0]?.created_at ?? null,
      };
    }),
  );
  return (
    <>
      <PageHeader title="All workspaces" description="Where each business or client stands. Each workspace's data stays separate." />
      <PortfolioTable rows={rows} />
    </>
  );
}
