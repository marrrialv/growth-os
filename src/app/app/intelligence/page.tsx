import type { Metadata } from "next";
import { IntelligenceClient } from "@/components/app/intelligence-client";
import { PageHeader } from "@/components/app/primitives";
import { planHasFeature } from "@/lib/billing/plans";
import type { Audit } from "@/lib/domain";
import { loadRecStatuses } from "@/lib/studio-data";
import { requireWorkspace } from "@/lib/workspace";

export const metadata: Metadata = { title: "Business Intelligence" };

export default async function IntelligencePage({ searchParams }: { searchParams: Promise<{ audit?: string; url?: string }> }) {
  const { db, workspace, business, plan } = await requireWorkspace();
  const { audit: auditId, url } = await searchParams;
  const audits = await db.select<Audit>("audits", {
    where: { workspace_id: workspace.id },
    order: [{ column: "created_at", ascending: false }],
    limit: 40,
  });
  const selected = audits.find((a) => a.id === auditId) ?? (auditId ? null : audits[0] ?? null);
  const recStatuses = await loadRecStatuses(db, workspace.id, "intelligence");
  return (
    <>
      <PageHeader
        title="Business Intelligence"
        description="Read a public website and find out what it really communicates: positioning, messaging, calls to action, trust signals and SEO basics."
      />
      <IntelligenceClient
        audits={audits}
        selected={selected}
        recStatuses={recStatuses}
        defaultUrl={business?.website_url ?? ""}
        autoRunUrl={url ?? null}
        canExport={planHasFeature(plan, "exports")}
      />
    </>
  );
}
