import type { Metadata } from "next";
import { CompetitorsClient, type CompetitorReport, type CompetitorSnapshot } from "@/components/app/competitors-client";
import { LockedModule, PageHeader } from "@/components/app/primitives";
import { PLANS, minimumPlanFor, planHasFeature } from "@/lib/billing/plans";
import type { Competitor } from "@/lib/domain";
import { loadRecStatuses } from "@/lib/studio-data";
import { requireWorkspace } from "@/lib/workspace";

export const metadata: Metadata = { title: "Competitor Intelligence" };

export default async function CompetitorsPage({ searchParams }: { searchParams: Promise<{ competitor?: string; report?: string }> }) {
  const { db, workspace, plan } = await requireWorkspace();
  const header = <PageHeader title="Competitor Intelligence" description="How competitors present themselves, based only on their public pages. If something can't be verified, it says so." />;
  if (!planHasFeature(plan, "competitors")) {
    return <>{header}<LockedModule feature="Competitor Intelligence" planName={minimumPlanFor("competitors").name} description="Save competitor profiles, compare positioning and pricing, and find possible ways to differentiate." /></>;
  }
  const { competitor, report } = await searchParams;
  const [competitors, reports, recStatuses] = await Promise.all([
    db.select<Competitor>("competitor_profiles", { where: { workspace_id: workspace.id }, order: [{ column: "created_at" }] }),
    db.select<CompetitorReport>("competitor_reports", { where: { workspace_id: workspace.id }, order: [{ column: "created_at", ascending: false }], limit: 20 }),
    loadRecStatuses(db, workspace.id, "competitors"),
  ]);
  const selectedReport = reports.find((r) => r.id === report) ?? null;
  const selectedCompetitor = selectedReport ? null : competitors.find((c) => c.id === competitor) ?? competitors[0] ?? null;
  const history = selectedCompetitor
    ? await db.select<CompetitorSnapshot>("competitor_snapshots", { where: { workspace_id: workspace.id, competitor_id: selectedCompetitor.id }, order: [{ column: "created_at", ascending: false }], limit: 20, columns: ["id", "changes", "source_url", "created_at"] })
    : [];
  return (
    <>
      {header}
      <CompetitorsClient
        competitors={competitors}
        reports={reports}
        selectedCompetitor={selectedCompetitor}
        selectedReport={selectedReport}
        recStatuses={recStatuses}
        limit={PLANS[plan].maxCompetitors}
        history={history}
      />
    </>
  );
}
