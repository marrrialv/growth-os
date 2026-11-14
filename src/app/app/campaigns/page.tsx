import type { Metadata } from "next";
import { CampaignsClient, type MetricLatest } from "@/components/app/campaigns-client";
import type { CampaignCarousel } from "@/components/app/creative/campaign-carousels";
import { PageHeader } from "@/components/app/primitives";
import { buildSeries } from "@/lib/analytics";
import { minimumPlanFor, planHasFeature } from "@/lib/billing/plans";
import type { Campaign, GeneratedAsset, Metric, MetricSnapshot, Persona } from "@/lib/domain";
import { requireWorkspace } from "@/lib/workspace";

export const metadata: Metadata = { title: "Campaigns" };

export default async function CampaignsPage({ searchParams }: { searchParams: Promise<{ campaign?: string }> }) {
  const { db, workspace, role, plan } = await requireWorkspace();
  const { campaign } = await searchParams;
  const ws = workspace.id;
  const [campaigns, personas, metrics, snapshots] = await Promise.all([
    db.select<Campaign>("campaigns", { where: { workspace_id: ws }, order: [{ column: "created_at", ascending: false }], limit: 100 }),
    db.select<Persona>("personas", { where: { workspace_id: ws } }),
    db.select<Metric>("metrics", { where: { workspace_id: ws } }),
    db.select<MetricSnapshot>("metric_snapshots", { where: { workspace_id: ws } }),
  ]);
  const selected = campaigns.find((c) => c.id === campaign) ?? campaigns[0] ?? null;
  const assets = selected
    ? await db.select<GeneratedAsset>("generated_assets", { where: { workspace_id: ws, campaign_id: selected.id }, order: [{ column: "created_at", ascending: false }], columns: ["id", "title", "asset_type", "approval", "created_at", "is_fallback"] })
    : [];
  const carousels = selected
    ? await db.select<CampaignCarousel>("creative_projects", { where: { workspace_id: ws, campaign_id: selected.id }, order: [{ column: "updated_at", ascending: false }], columns: ["id", "name", "format", "thumbnail", "status", "updated_at"] })
    : [];
  const series: MetricLatest[] = buildSeries(metrics, snapshots).map((s) => ({
    id: s.metric.id,
    label: s.metric.label,
    unit: s.metric.unit,
    latest: s.latest,
    source: s.metric.is_demo ? "demo data" : s.metric.source,
    date: s.latestDate,
  }));
  return (
    <>
      <PageHeader title="Campaigns" description="Plan one objective across channels, draft every asset, get them approved, and record what happened." />
      <CampaignsClient
        campaigns={campaigns}
        selected={selected}
        assets={assets}
        personas={personas}
        metrics={series}
        canEdit={role !== "viewer"}
        canApprove={["owner", "admin", "manager"].includes(role)}
        canGenerate={planHasFeature(plan, "marketing")}
        planName={minimumPlanFor("marketing").name}
        carousels={carousels}
        canCreative={planHasFeature(plan, "creative_studio")}
      />
    </>
  );
}
