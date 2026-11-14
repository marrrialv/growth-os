import type { Metadata } from "next";
import { MarketingStudio } from "@/components/app/marketing-studio";
import { GalleryHorizontalEnd } from "lucide-react";
import Link from "next/link";
import { LockedModule, PageHeader } from "@/components/app/primitives";
import { buttonVariants } from "@/components/ui/button";
import { minimumPlanFor, planHasFeature } from "@/lib/billing/plans";
import type { Campaign, GeneratedAsset } from "@/lib/domain";
import { requireWorkspace } from "@/lib/workspace";

export const metadata: Metadata = { title: "Marketing Studio" };

export default async function MarketingPage({ searchParams }: { searchParams: Promise<{ asset?: string; campaign?: string }> }) {
  const { db, workspace, plan, business, role } = await requireWorkspace();
  const header = <PageHeader title="Marketing Studio" description="Ads, emails, posts, scripts and campaign briefs that start from what Growth OS knows about your business." actions={<Link href="/app/creative/new" className={buttonVariants({ variant: "outline", size: "sm" })}><GalleryHorizontalEnd /> Design a carousel</Link>} />;
  if (!planHasFeature(plan, "marketing")) {
    return <>{header}<LockedModule feature="Marketing Studio" planName={minimumPlanFor("marketing").name} description="Generate, edit and export marketing in many formats, and organize it into campaigns." /></>;
  }
  const { asset: assetId, campaign } = await searchParams;
  const [assets, campaigns, templates] = await Promise.all([
    db.select<GeneratedAsset>("generated_assets", { where: { workspace_id: workspace.id, module: "marketing" }, order: [{ column: "created_at", ascending: false }], limit: 100 }),
    db.select<Campaign>("campaigns", { where: { workspace_id: workspace.id }, order: [{ column: "created_at", ascending: false }], limit: 50 }),
    db.select<{ id: string; name: string; inputs: Record<string, string> }>("prompt_templates", { where: { workspace_id: workspace.id, module: "marketing" }, order: [{ column: "created_at", ascending: false }], limit: 50 }),
  ]);
  const activeCampaign = campaigns.some((c) => c.id === campaign) ? campaign! : null;
  const pool = activeCampaign ? assets.filter((a) => a.campaign_id === activeCampaign) : assets;
  const selected = assets.find((a) => a.id === assetId) ?? (assetId ? null : pool[0] ?? null);
  return (
    <>
      {header}
      <MarketingStudio
        key={selected?.id ?? activeCampaign ?? "new"}
        assets={assets}
        selected={selected}
        campaigns={campaigns}
        activeCampaign={activeCampaign}
        defaultAudience={business?.target_audience ?? ""}
        templates={templates}
        canApprove={["owner", "admin", "manager"].includes(role)}
      />
    </>
  );
}
