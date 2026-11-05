import type { Metadata } from "next";
import { ExperimentsClient } from "@/components/app/experiments-client";
import { LockedModule, PageHeader } from "@/components/app/primitives";
import { minimumPlanFor, planHasFeature } from "@/lib/billing/plans";
import type { Experiment } from "@/lib/domain";
import { requireWorkspace } from "@/lib/workspace";

export const metadata: Metadata = { title: "Experiments" };

export default async function ExperimentsPage() {
  const { db, workspace, plan, role } = await requireWorkspace();
  const header = <PageHeader title="Experiments" description="Every idea you test: the hypothesis, how you'll measure it, and what really happened." />;
  if (!planHasFeature(plan, "experiments")) {
    return <>{header}<LockedModule feature="Experiment tracking" planName={minimumPlanFor("experiments").name} description="Track hypotheses and measured results in one library, so you learn from every test." /></>;
  }
  const [experiments, metrics] = await Promise.all([
    db.select<Experiment>("experiments", { where: { workspace_id: workspace.id }, order: [{ column: "created_at", ascending: false }], limit: 200 }),
    db.select<{ id: string; label: string }>("metrics", { where: { workspace_id: workspace.id }, columns: ["id", "label"] }),
  ]);
  return (
    <>
      {header}
      <ExperimentsClient experiments={experiments} metrics={metrics} canEdit={role !== "viewer"} />
    </>
  );
}
