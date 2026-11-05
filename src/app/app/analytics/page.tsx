import type { Metadata } from "next";
import { AnalyticsClient } from "@/components/app/analytics-client";
import { PageHeader } from "@/components/app/primitives";
import { buildSeries, goalProgress } from "@/lib/analytics";
import { minimumPlanFor, planHasFeature } from "@/lib/billing/plans";
import { MODEL_METRICS, type GeneratedAsset, type Goal, type Metric, type MetricSnapshot } from "@/lib/domain";
import { loadRecStatuses } from "@/lib/studio-data";
import { requireWorkspace } from "@/lib/workspace";

export const metadata: Metadata = { title: "Analytics" };

export default async function AnalyticsPage() {
  const { db, workspace, business, plan } = await requireWorkspace();
  const ws = workspace.id;
  const [metrics, snapshots, goals, summaries, recStatuses] = await Promise.all([
    db.select<Metric>("metrics", { where: { workspace_id: ws }, order: [{ column: "created_at" }] }),
    db.select<MetricSnapshot>("metric_snapshots", { where: { workspace_id: ws } }),
    db.select<Goal>("business_goals", { where: { workspace_id: ws, status: "active" }, order: [{ column: "created_at" }] }),
    db.select<GeneratedAsset>("generated_assets", { where: { workspace_id: ws, module: "analytics" }, order: [{ column: "created_at", ascending: false }], limit: 1 }),
    loadRecStatuses(db, ws, "analytics"),
  ]);
  const series = buildSeries(metrics, snapshots);
  // Only metrics that matter for this kind of business are suggested. Anything else can be added as a custom metric.
  const suggested = MODEL_METRICS[business!.business_model];
  return (
    <>
      <PageHeader title="Analytics" description="Your numbers, from manual entry, CSV imports and connected services. Every value shows where it came from and how fresh it is." />
      <AnalyticsClient
        series={series}
        suggested={suggested}
        goals={goalProgress(goals, series)}
        summary={summaries[0] ?? null}
        canSummarize={planHasFeature(plan, "analytics_ai")}
        summaryPlanName={minimumPlanFor("analytics_ai").name}
        recStatuses={recStatuses}
      />
    </>
  );
}
