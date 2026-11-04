import type { Metadata } from "next";
import { LockedModule, PageHeader } from "@/components/app/primitives";
import { Studio } from "@/components/app/studio";
import { CONVERSION_MODES } from "@/lib/ai/catalog";
import { minimumPlanFor, planHasFeature } from "@/lib/billing/plans";
import { loadStudio } from "@/lib/studio-data";
import { requireWorkspace } from "@/lib/workspace";

export const metadata: Metadata = { title: "Conversion Studio" };

export default async function ConversionPage({ searchParams }: { searchParams: Promise<{ asset?: string }> }) {
  const { db, workspace, plan, business } = await requireWorkspace();
  const header = <PageHeader title="Conversion Studio" description="Analyze a landing page, rewrite its messaging, restructure it and plan the tests worth running." />;
  if (!planHasFeature(plan, "conversion")) {
    return <>{header}<LockedModule feature="Conversion Studio" planName={minimumPlanFor("conversion").name} description="Better headlines, CTAs and value propositions, wireframe-style page structures, and A/B test ideas." /></>;
  }
  const { asset } = await searchParams;
  const data = await loadStudio(db, workspace.id, "conversion", asset);
  return (
    <>
      {header}
      <Studio
        key={data.selected?.id ?? "new"}
        workflow="conversion_studio"
        module="conversion"
        modes={CONVERSION_MODES}
        {...data}
        detailsLabel="Page copy or notes"
        detailsPlaceholder="Paste the current copy, or describe the page, its audience and the action you want visitors to take."
        urlLabel="Page URL"
        defaultUrl={business?.website_url ?? ""}
        canExport={planHasFeature(plan, "exports")}
      />
    </>
  );
}
