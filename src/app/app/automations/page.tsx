import type { Metadata } from "next";
import { AutomationsClient } from "@/components/app/automations-client";
import { LockedModule, PageHeader } from "@/components/app/primitives";
import type { RuleRow, RunRow } from "@/lib/automation/catalog";
import { minimumPlanFor, planHasFeature } from "@/lib/billing/plans";
import { requireWorkspace } from "@/lib/workspace";

export const metadata: Metadata = { title: "Automations" };

export default async function AutomationsPage() {
  const { db, workspace, plan, role } = await requireWorkspace();
  const header = <PageHeader title="Automations" description="Rules that keep work moving: if this happens, do that. You can always see what each one does and has done." />;
  if (!planHasFeature(plan, "automations")) {
    return <>{header}<LockedModule feature="Automations" planName={minimumPlanFor("automations").name} description="Create tasks when audits find issues, get told about overdue work, and recheck competitors on a schedule." /></>;
  }
  const [rules, runs, metrics] = await Promise.all([
    db.select<RuleRow>("automation_rules", { where: { workspace_id: workspace.id }, order: [{ column: "created_at", ascending: false }] }),
    db.select<RunRow>("automation_runs", { where: { workspace_id: workspace.id }, order: [{ column: "created_at", ascending: false }], limit: 50 }),
    db.select<{ id: string; label: string }>("metrics", { where: { workspace_id: workspace.id }, columns: ["id", "label"] }),
  ]);
  return (
    <>
      {header}
      <AutomationsClient rules={rules} runs={runs} metrics={metrics} canManage={["owner", "admin", "manager"].includes(role)} />
    </>
  );
}
