import type { Metadata } from "next";
import { LibraryClient, type LibraryItem } from "@/components/app/library-client";
import { PageHeader } from "@/components/app/primitives";
import { ASSET_TYPES } from "@/lib/ai/catalog";
import type { Audit, Campaign, Competitor, GeneratedAsset, GrowthPlan, RecommendationRow } from "@/lib/domain";
import { MODULES, type ModuleId } from "@/lib/domain";
import { hostnameOf } from "@/lib/utils";
import { requireWorkspace } from "@/lib/workspace";

export const metadata: Metadata = { title: "Library" };

const LABELS: Record<string, string> = {
  audits: "Audits",
  marketing: "Marketing assets",
  campaigns: "Campaigns",
  optimization: "Pricing, retention and conversion",
  plans: "Growth plans",
  competitors: "Competitors",
  reports: "Competitor reports",
  recommendations: "Recommendations",
  threads: "Strategy conversations",
};

export default async function LibraryPage({ searchParams }: { searchParams: Promise<{ type?: string }> }) {
  const { db, workspace } = await requireWorkspace();
  const ws = workspace.id;
  const newest = [{ column: "created_at", ascending: false }];
  const [audits, assets, campaigns, plans, competitors, reports, recs, threads] = await Promise.all([
    db.select<Audit>("audits", { where: { workspace_id: ws }, order: newest, limit: 100, columns: ["id", "url", "title", "created_at", "is_fallback"] }),
    db.select<GeneratedAsset>("generated_assets", { where: { workspace_id: ws }, order: newest, limit: 200, columns: ["id", "module", "asset_type", "title", "created_at", "is_fallback"] }),
    db.select<Campaign>("campaigns", { where: { workspace_id: ws }, order: newest, limit: 100 }),
    db.select<GrowthPlan>("growth_plans", { where: { workspace_id: ws }, order: newest, limit: 100, columns: ["id", "horizon", "title", "status", "created_at", "is_fallback"] }),
    db.select<Competitor>("competitor_profiles", { where: { workspace_id: ws }, order: newest, limit: 100, columns: ["id", "name", "website_url", "created_at", "is_fallback"] }),
    db.select<{ id: string; title: string; created_at: string; is_fallback: boolean }>("competitor_reports", { where: { workspace_id: ws }, order: newest, limit: 100, columns: ["id", "title", "created_at", "is_fallback"] }),
    db.select<RecommendationRow>("recommendations", { where: { workspace_id: ws, status: "open" }, order: newest, limit: 100 }),
    db.select<{ id: string; title: string; updated_at: string }>("strategist_threads", { where: { workspace_id: ws }, order: [{ column: "updated_at", ascending: false }], limit: 100 }),
  ]);

  const items: LibraryItem[] = [
    ...audits.map((a) => ({ id: a.id, type: "audits", typeLabel: "Audit", title: hostnameOf(a.url), detail: a.title, date: a.created_at, href: `/app/intelligence?audit=${a.id}`, preview: a.is_fallback })),
    ...assets.map((a) => {
      const isMarketing = a.module === "marketing" || a.module === "content";
      const isLaunch = a.module === "launch";
      const href = a.module === "analytics" ? "/app/analytics" : `/app/${a.module}?asset=${a.id}`;
      return {
        id: a.id,
        type: isLaunch ? "plans" : isMarketing ? "marketing" : "optimization",
        typeLabel: a.module === "content" ? "Content plan" : isLaunch ? "Launch path" : isMarketing ? ASSET_TYPES.find((t) => t.id === a.asset_type)?.label ?? "Marketing asset" : MODULES[a.module as ModuleId]?.label ?? a.module,
        title: a.title,
        detail: "",
        date: a.created_at,
        href,
        preview: a.is_fallback,
      };
    }),
    ...campaigns.map((c) => ({ id: c.id, type: "campaigns", typeLabel: "Campaign", title: c.name, detail: c.status, date: c.created_at, href: `/app/marketing?campaign=${c.id}`, preview: false })),
    ...plans.map((p) => ({ id: p.id, type: "plans", typeLabel: `${p.horizon}-day plan`, title: p.title, detail: p.status, date: p.created_at, href: `/app/planner?plan=${p.id}`, preview: p.is_fallback })),
    ...competitors.map((c) => ({ id: c.id, type: "competitors", typeLabel: "Competitor", title: c.name, detail: hostnameOf(c.website_url), date: c.created_at, href: `/app/competitors?competitor=${c.id}`, preview: c.is_fallback })),
    ...reports.map((r) => ({ id: r.id, type: "reports", typeLabel: "Competitor report", title: r.title, detail: "", date: r.created_at, href: `/app/competitors?report=${r.id}`, preview: r.is_fallback })),
    ...recs.map((r) => ({
      id: r.id,
      type: "recommendations",
      typeLabel: "Recommendation",
      title: r.title,
      detail: `${r.priority} priority, from ${r.source_module}`,
      date: r.created_at,
      href: recHref(r),
      preview: r.is_fallback,
    })),
    ...threads.map((t) => ({ id: t.id, type: "threads", typeLabel: "Strategy conversation", title: t.title, detail: "", date: t.updated_at, href: `/app/strategist?thread=${t.id}`, preview: false })),
  ].sort((a, b) => b.date.localeCompare(a.date));

  const types = Object.keys(LABELS)
    .map((id) => ({ id, label: LABELS[id], count: items.filter((i) => i.type === id).length }))
    .filter((t) => t.count > 0);
  const { type } = await searchParams;

  return (
    <>
      <PageHeader title="Library" description="Everything saved in this workspace, in one place." />
      <LibraryClient items={items} types={types} initialType={type && LABELS[type] ? type : "all"} />
    </>
  );
}

function recHref(r: RecommendationRow) {
  if (!r.source_id) return MODULES[r.source_module as ModuleId]?.href ?? "/app";
  switch (r.source_module) {
    case "intelligence": return `/app/intelligence?audit=${r.source_id}`;
    case "strategist": return `/app/strategist?thread=${r.source_id}`;
    case "competitors": return `/app/competitors?report=${r.source_id}`;
    default: return `/app/${r.source_module}?asset=${r.source_id}`;
  }
}
