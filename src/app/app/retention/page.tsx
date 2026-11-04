import type { Metadata } from "next";
import { LockedModule, PageHeader } from "@/components/app/primitives";
import { Studio } from "@/components/app/studio";
import { RETENTION_MODES } from "@/lib/ai/catalog";
import { minimumPlanFor, planHasFeature } from "@/lib/billing/plans";
import { loadStudio } from "@/lib/studio-data";
import { requireWorkspace } from "@/lib/workspace";

export const metadata: Metadata = { title: "Onboarding & Retention" };

export default async function RetentionPage({ searchParams }: { searchParams: Promise<{ asset?: string }> }) {
  const { db, workspace, plan } = await requireWorkspace();
  const header = <PageHeader title="Onboarding & Retention" description="Find friction in how customers get started, then write the emails and campaigns that keep them." />;
  if (!planHasFeature(plan, "retention")) {
    return <>{header}<LockedModule feature="Onboarding & Retention" planName={minimumPlanFor("retention").name} description="Analyze onboarding, generate welcome sequences and plan retention campaigns suited to your business model." /></>;
  }
  const { asset } = await searchParams;
  const data = await loadStudio(db, workspace.id, "retention", asset);
  return (
    <>
      {header}
      <Studio
        key={data.selected?.id ?? "new"}
        workflow="retention_optimizer"
        module="retention"
        modes={RETENTION_MODES}
        {...data}
        detailsLabel="Your flow and data"
        detailsPlaceholder="Describe what happens after someone buys or signs up. Include churn numbers, repeat purchase rates or customer feedback if you have them."
        urlLabel="Onboarding or welcome page URL"
        defaultUrl=""
        canExport={planHasFeature(plan, "exports")}
      />
    </>
  );
}
