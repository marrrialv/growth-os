import type { Metadata } from "next";
import { LockedModule, PageHeader } from "@/components/app/primitives";
import { Studio } from "@/components/app/studio";
import { PRICING_MODES } from "@/lib/ai/catalog";
import { minimumPlanFor, planHasFeature } from "@/lib/billing/plans";
import { loadStudio } from "@/lib/studio-data";
import { requireWorkspace } from "@/lib/workspace";

export const metadata: Metadata = { title: "Pricing & Monetization" };

export default async function PricingPage({ searchParams }: { searchParams: Promise<{ asset?: string }> }) {
  const { db, workspace, plan, business } = await requireWorkspace();
  const header = <PageHeader title="Pricing & Monetization" description="Review your pricing, develop tiers and find more revenue. Conclusions backed by your data are kept apart from general guidance." />;
  if (!planHasFeature(plan, "pricing")) {
    return <>{header}<LockedModule feature="Pricing & Monetization" planName={minimumPlanFor("pricing").name} description="Review your structure, compare packaging and write pricing-page copy, all based on your business." /></>;
  }
  const { asset } = await searchParams;
  const data = await loadStudio(db, workspace.id, "pricing", asset);
  return (
    <>
      {header}
      <Studio
        key={data.selected?.id ?? "new"}
        workflow="pricing_advisor"
        module="pricing"
        modes={PRICING_MODES}
        {...data}
        detailsLabel="Current pricing and data"
        detailsPlaceholder="Your prices, what's included, conversion or revenue data, what customers say about price…"
        urlLabel="Pricing page URL"
        defaultUrl={business?.website_url ?? ""}
        canExport={planHasFeature(plan, "exports")}
      />
    </>
  );
}
