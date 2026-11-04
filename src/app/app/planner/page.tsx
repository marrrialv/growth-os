import type { Metadata } from "next";
import { PlannerClient } from "@/components/app/planner-client";
import { PageHeader } from "@/components/app/primitives";
import { planHasFeature } from "@/lib/billing/plans";
import { buildBusinessContext } from "@/lib/context/engine";
import type { GrowthPlan, Task } from "@/lib/domain";
import { requireWorkspace } from "@/lib/workspace";

export const metadata: Metadata = { title: "Growth Planner" };

export default async function PlannerPage({ searchParams }: { searchParams: Promise<{ plan?: string }> }) {
  const { db, workspace, plan, business } = await requireWorkspace();
  const { plan: planId } = await searchParams;
  const plans = await db.select<GrowthPlan>("growth_plans", {
    where: { workspace_id: workspace.id },
    order: [{ column: "created_at", ascending: false }],
    limit: 30,
  });
  const selected = plans.find((p) => p.id === planId) ?? plans[0] ?? null;
  const [tasks, context] = await Promise.all([
    selected
      ? db.select<Task>("tasks", { where: { workspace_id: workspace.id, plan_id: selected.id }, order: [{ column: "due_date" }] })
      : Promise.resolve([]),
    buildBusinessContext(db, workspace.id, business!, ["profile", "goals", "audit", "recommendations", "metrics", "tasks"]),
  ]);
  return (
    <>
      <PageHeader title="Growth Planner" description="Turn what you know into a plan you can finish. Every plan becomes a project with dated, prioritized tasks." />
      <PlannerClient
        plans={plans}
        selected={selected}
        tasks={tasks}
        allowed={{ 7: planHasFeature(plan, "plan_7"), 30: planHasFeature(plan, "plan_30"), 90: planHasFeature(plan, "plan_90") }}
        usedSources={context.sources.map((s) => s.label)}
      />
    </>
  );
}
