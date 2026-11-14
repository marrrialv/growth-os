import type { Metadata } from "next";
import { CreativeHome, type ProjectSummary, type TemplateSummary } from "@/components/app/creative/home";
import type { ClientAsset } from "@/components/app/creative/shared";
import { LockedModule, PageHeader } from "@/components/app/primitives";
import { minimumPlanFor, planHasFeature } from "@/lib/billing/plans";
import type { BrandKit } from "@/lib/creative/types";
import { requireWorkspace } from "@/lib/workspace";

export const metadata: Metadata = { title: "Creative Studio" };

export default async function CreativePage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const { db, workspace, role, plan } = await requireWorkspace();
  const { tab } = await searchParams;
  const header = <PageHeader title="Social Creative Studio" description="Carousels and photo slideshows for Instagram and TikTok, written from what Growth OS knows about your business and designed with your brand." />;
  if (!planHasFeature(plan, "creative_studio")) {
    return (
      <>
        {header}
        <LockedModule feature="The Creative Studio" planName={minimumPlanFor("creative_studio").name} description="Plan, write and design carousels for Instagram and TikTok with your brand kit and real product screenshots, then export them as images." />
      </>
    );
  }
  const ws = workspace.id;
  const [projects, kits, templates, assets, campaigns] = await Promise.all([
    db.select<ProjectSummary>("creative_projects", { where: { workspace_id: ws }, order: [{ column: "updated_at", ascending: false }], limit: 300, columns: ["id", "name", "format", "objective", "status", "favorite", "thumbnail", "campaign_id", "is_fallback", "source", "created_at", "updated_at", "concept"] }),
    db.select<BrandKit>("brand_kits", { where: { workspace_id: ws }, order: [{ column: "is_default", ascending: false }, { column: "created_at" }] }),
    db.select<TemplateSummary>("creative_templates", { where: { workspace_id: ws }, order: [{ column: "created_at", ascending: false }], columns: ["id", "name", "format", "theme", "favorite", "created_at", "design"] }),
    db.select<ClientAsset>("creative_assets", { where: { workspace_id: ws }, order: [{ column: "created_at", ascending: false }], limit: 500, columns: ["id", "kind", "name", "mime_type", "width", "height", "palette", "description", "analysis", "generation", "created_at"] }),
    db.select<{ id: string; name: string }>("campaigns", { where: { workspace_id: ws }, columns: ["id", "name"], order: [{ column: "created_at", ascending: false }] }),
  ]);
  return (
    <>
      {header}
      <CreativeHome
        projects={projects}
        kits={kits}
        templates={templates.map((t) => ({ ...t, layouts: (t as unknown as { design: { layouts: { layout: string }[] } }).design.layouts.map((l) => l.layout), design: undefined }))}
        assets={assets}
        campaigns={campaigns}
        canEdit={role !== "viewer"}
        initialTab={["projects", "brand", "images", "ideas"].includes(tab ?? "") ? (tab as "projects") : "projects"}
      />
    </>
  );
}
