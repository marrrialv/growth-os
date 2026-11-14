import type { Metadata } from "next";
import { CreativeWizard, type CompetitorNote } from "@/components/app/creative/wizard";
import type { ClientAsset } from "@/components/app/creative/shared";
import { LockedModule, PageHeader } from "@/components/app/primitives";
import { minimumPlanFor, planHasFeature } from "@/lib/billing/plans";
import { FORMAT_IDEAS } from "@/lib/creative/ideas";
import type { BrandKit } from "@/lib/creative/types";
import type { Competitor, RecommendationRow } from "@/lib/domain";
import { formatDate } from "@/lib/utils";
import { requireWorkspace } from "@/lib/workspace";
import { redirect } from "next/navigation";

export const metadata: Metadata = { title: "New carousel" };

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Competitor findings with their evidence, date and source, so nothing is passed on as the user's. */
function competitorNote(c: Competitor): CompetitorNote | null {
  if (!c.analysis || c.is_fallback) return null;
  const lines = Object.entries(c.analysis)
    .map(([field, v]) => ({ field, v: v as { finding?: string; status?: string; source?: string } }))
    .filter(({ v }) => v && typeof v === "object" && v.finding && v.status !== "unavailable")
    .slice(0, 8)
    .map(({ field, v }) => `${field.replace(/_/g, " ")}: ${v.finding} (${v.status}${v.source ? `, ${v.source}` : ""})`);
  if (!lines.length) return null;
  return { id: c.id, name: c.name, date: c.analyzed_at ? formatDate(c.analyzed_at, { month: "short", day: "numeric", year: "numeric" }) : "", lines };
}

export default async function NewCreativePage({ searchParams }: { searchParams: Promise<{ rec?: string; campaign?: string; idea?: string; template?: string }> }) {
  const { db, workspace, role, plan, business } = await requireWorkspace();
  if (!planHasFeature(plan, "creative_studio")) {
    return (
      <>
        <PageHeader title="New carousel" />
        <LockedModule feature="The Creative Studio" planName={minimumPlanFor("creative_studio").name} description="Plan, write and design carousels for Instagram and TikTok with your brand kit and real product screenshots." />
      </>
    );
  }
  if (role === "viewer") redirect("/app/creative");
  const params = await searchParams;
  const ws = workspace.id;
  const [kits, assets, campaigns, competitors, recommendation, template] = await Promise.all([
    db.select<BrandKit>("brand_kits", { where: { workspace_id: ws }, order: [{ column: "is_default", ascending: false }, { column: "created_at" }] }),
    db.select<ClientAsset>("creative_assets", { where: { workspace_id: ws, kind: ["screenshot", "inspiration", "logo"] }, order: [{ column: "created_at", ascending: false }], limit: 200, columns: ["id", "kind", "name", "mime_type", "width", "height", "palette", "description", "analysis", "generation", "created_at"] }),
    db.select<{ id: string; name: string; objective: string }>("campaigns", { where: { workspace_id: ws }, columns: ["id", "name", "objective"], order: [{ column: "created_at", ascending: false }] }),
    db.select<Competitor>("competitor_profiles", { where: { workspace_id: ws }, limit: 12 }),
    params.rec && uuid.test(params.rec) ? db.one<RecommendationRow>("recommendations", { id: params.rec, workspace_id: ws }) : null,
    params.template && uuid.test(params.template) ? db.one<{ id: string; name: string; format: string; theme: string }>("creative_templates", { id: params.template, workspace_id: ws }) : null,
  ]);
  const idea = FORMAT_IDEAS.find((i) => i.id === params.idea) ?? null;
  const campaign = campaigns.find((c) => c.id === params.campaign) ?? null;
  return (
    <>
      <PageHeader title="New carousel" description="Tell Growth OS where to start. It proposes a few concepts, you pick one, and it writes and designs the slides." />
      <CreativeWizard
        business={{ name: business!.name, offer: business!.products || business!.description, audience: business!.target_audience, website: business!.website_url ?? "" }}
        kits={kits}
        assets={assets}
        campaigns={campaigns}
        competitors={competitors.map(competitorNote).filter((c): c is CompetitorNote => Boolean(c))}
        prefill={{
          recommendation: recommendation ? { id: recommendation.id, title: recommendation.title, what: recommendation.what } : null,
          ideaId: idea?.id ?? "",
          campaignId: campaign?.id ?? null,
          template: template ? { id: template.id, name: template.name, format: template.format, theme: template.theme } : null,
        }}
      />
    </>
  );
}
