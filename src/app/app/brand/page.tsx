import type { Metadata } from "next";
import { BrandClient } from "@/components/app/brand-client";
import { PageHeader } from "@/components/app/primitives";
import type { BrandProfile, Persona } from "@/lib/domain";
import { requireWorkspace } from "@/lib/workspace";

export const metadata: Metadata = { title: "Brand & Personas" };

export default async function BrandPage() {
  const { db, workspace, role } = await requireWorkspace();
  const [brand, personas] = await Promise.all([
    db.one<BrandProfile>("brand_profiles", { workspace_id: workspace.id }),
    db.select<Persona>("personas", { where: { workspace_id: workspace.id }, order: [{ column: "created_at" }] }),
  ]);
  return (
    <>
      <PageHeader title="Brand & Personas" description="How you sound and who you're talking to. Everything Growth OS writes for you follows this." />
      <BrandClient key={brand ? "saved" : "new"} brand={brand} personas={personas} canEdit={role !== "viewer"} />
    </>
  );
}
