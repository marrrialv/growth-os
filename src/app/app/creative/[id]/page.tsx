import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { EditorLoader } from "@/components/app/creative/editor-loader";
import type { ClientAsset } from "@/components/app/creative/shared";
import { planHasFeature } from "@/lib/billing/plans";
import type { BrandKit, CreativeProject } from "@/lib/creative/types";
import { hostnameOf } from "@/lib/utils";
import { requireWorkspace } from "@/lib/workspace";

export const metadata: Metadata = { title: "Carousel editor" };

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function CreativeEditorPage({ params }: { params: Promise<{ id: string }> }) {
  const { db, workspace, role, plan, business } = await requireWorkspace();
  if (!planHasFeature(plan, "creative_studio")) redirect("/app/creative");
  const { id } = await params;
  if (!uuid.test(id)) notFound();
  const ws = workspace.id;
  const project = await db.one<CreativeProject>("creative_projects", { id, workspace_id: ws });
  if (!project) notFound();
  const [kits, assets, versions, campaigns] = await Promise.all([
    db.select<BrandKit>("brand_kits", { where: { workspace_id: ws }, order: [{ column: "is_default", ascending: false }, { column: "created_at" }] }),
    db.select<ClientAsset>("creative_assets", { where: { workspace_id: ws, kind: ["screenshot", "logo", "photo", "generated"] }, order: [{ column: "created_at", ascending: false }], limit: 300, columns: ["id", "kind", "name", "mime_type", "width", "height", "palette", "description", "analysis", "generation", "created_at"] }),
    db.select<{ id: string; version: number; note: string; created_at: string }>("creative_versions", { where: { workspace_id: ws, project_id: id }, order: [{ column: "version", ascending: false }], limit: 30, columns: ["id", "version", "note", "created_at"] }),
    db.select<{ id: string; name: string }>("campaigns", { where: { workspace_id: ws }, columns: ["id", "name"], order: [{ column: "created_at", ascending: false }] }),
  ]);
  return (
    <EditorLoader
      project={project}
      kits={kits}
      assets={assets}
      versions={versions}
      campaigns={campaigns}
      canEdit={role !== "viewer"}
      handle={business?.website_url ? hostnameOf(business.website_url) : ""}
    />
  );
}
