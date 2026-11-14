"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { minimumPlanFor, planHasFeature } from "@/lib/billing/plans";
import { FORMATS } from "@/lib/creative/formats";
import { FONTS } from "@/lib/creative/fonts";
import { recompose } from "@/lib/creative/layout";
import { referencedAssets, slidesSchema } from "@/lib/creative/schema";
import { assetInfo, brandBundle, loadAssets, loadProject } from "@/lib/creative/server";
import { OBJECTIVES, THEMES, type CreativeProject, type Slide } from "@/lib/creative/types";
import { removeFile } from "@/lib/storage";
import { parsePatch } from "@/lib/validation";
import { ActionError, logActivity, workspaceForAction, type WorkspaceContext } from "@/lib/workspace";
import { safely, type ActionResult } from "./result";

const uuid = z.string().uuid();
const formatId = z.enum(Object.keys(FORMATS) as [keyof typeof FORMATS, ...(keyof typeof FORMATS)[]]);
const objectiveId = z.enum(OBJECTIVES.map((o) => o.id) as [string, ...string[]]);
const themeId = z.enum(THEMES.map((t) => t.id) as [string, ...string[]]);
const hex = z.string().regex(/^#[0-9a-fA-F]{6}$/, "Colors are hex codes like #B8F24E.");
const fontId = z.enum(FONTS.map((f) => f.id) as [string, ...string[]]);

async function studio(access: "read" | "edit" = "edit") {
  const ctx = await workspaceForAction(access);
  if (!planHasFeature(ctx.plan, "creative_studio")) throw new ActionError(`The Social Creative Studio is available on the ${minimumPlanFor("creative_studio").name} plan and above.`);
  return ctx;
}

async function ownProject(ctx: WorkspaceContext, id: string) {
  const project = await loadProject(ctx.db, ctx.workspace.id, uuid.parse(id));
  if (!project) throw new ActionError("That project wasn't found in this workspace.");
  return project;
}

/** Foreign references are also enforced by the database; this gives a clear message first. */
async function checkRefs(ctx: WorkspaceContext, refs: { brandKitId?: string | null; campaignId?: string | null; recommendationId?: string | null; assetIds?: string[] }) {
  const ws = ctx.workspace.id;
  if (refs.brandKitId && !(await ctx.db.one("brand_kits", { id: refs.brandKitId, workspace_id: ws }))) throw new ActionError("That brand kit wasn't found.");
  if (refs.campaignId && !(await ctx.db.one("campaigns", { id: refs.campaignId, workspace_id: ws }))) throw new ActionError("That campaign wasn't found.");
  if (refs.recommendationId && !(await ctx.db.one("recommendations", { id: refs.recommendationId, workspace_id: ws }))) throw new ActionError("That recommendation wasn't found.");
  if (refs.assetIds?.length) {
    const found = await loadAssets(ctx.db, ws, refs.assetIds);
    if (found.length !== new Set(refs.assetIds).size) throw new ActionError("One of those images isn't in this workspace.");
  }
}

const revalidate = (id?: string) => {
  revalidatePath("/app/creative");
  if (id) revalidatePath(`/app/creative/${id}`);
};

// Projects --------------------------------------------------------------------------

const briefSchema = z.object({
  idea: z.string().trim().max(3000).default(""),
  productDetails: z.string().trim().max(4000).default(""),
  urls: z.array(z.string().trim().url().max(500)).max(5).default([]),
  screenshotIds: z.array(uuid).max(12).default([]),
  inspirationIds: z.array(uuid).max(6).default([]),
  formatIdeaId: z.string().max(40).default(""),
  slideCount: z.number().int().min(3).max(35).nullable().default(null),
  competitorNotes: z.string().trim().max(3000).default(""),
  templateId: z.string().uuid().nullable().default(null),
});

const newProjectSchema = z.object({
  name: z.string().trim().min(1, "Give the project a name.").max(140),
  source: z.enum(["business", "inspiration", "idea", "format", "recommendation"]),
  objective: objectiveId,
  format: formatId,
  brandKitId: uuid.nullable().default(null),
  campaignId: uuid.nullable().default(null),
  recommendationId: uuid.nullable().default(null),
  brief: briefSchema,
});

export async function createCreativeProject(raw: z.input<typeof newProjectSchema>): Promise<ActionResult<{ id: string }>> {
  return safely(async () => {
    const ctx = await studio();
    const input = newProjectSchema.parse(raw);
    await checkRefs(ctx, { brandKitId: input.brandKitId, campaignId: input.campaignId, recommendationId: input.recommendationId, assetIds: [...input.brief.screenshotIds, ...input.brief.inspirationIds] });
    if (input.brief.templateId && !(await ctx.db.one("creative_templates", { id: input.brief.templateId, workspace_id: ctx.workspace.id }))) throw new ActionError("That template wasn't found.");
    const [project] = await ctx.db.insert<{ id: string }>("creative_projects", {
      workspace_id: ctx.workspace.id,
      name: input.name,
      source: input.source,
      objective: input.objective,
      format: input.format,
      brand_kit_id: input.brandKitId,
      campaign_id: input.campaignId,
      recommendation_id: input.recommendationId,
      brief: input.brief,
      created_by: ctx.user.id,
    });
    await logActivity(ctx, { action: "creative.created", summary: `Started the carousel "${input.name}"`, entityType: "creative_project", entityId: project.id, href: `/app/creative/${project.id}` });
    revalidate();
    return { id: project.id };
  });
}

const projectPatch = z.object({
  name: z.string().trim().min(1).max(140),
  objective: objectiveId,
  theme: themeId,
  brand_kit_id: uuid.nullable(),
  campaign_id: uuid.nullable(),
  caption: z.string().max(2200),
  hashtags: z.array(z.string().trim().regex(/^#?[\p{L}\p{N}_]{1,60}$/u, "Hashtags are one word each.")).max(30),
  status: z.enum(["draft", "ready", "archived"]),
  favorite: z.boolean(),
});

export async function updateCreativeProject(id: string, raw: unknown): Promise<ActionResult> {
  return safely(async () => {
    const ctx = await studio();
    await ownProject(ctx, id);
    const patch = parsePatch(projectPatch, raw);
    await checkRefs(ctx, { brandKitId: patch.brand_kit_id, campaignId: patch.campaign_id });
    if (patch.hashtags) patch.hashtags = patch.hashtags.map((h) => (h.startsWith("#") ? h : `#${h}`));
    if (Object.keys(patch).length) await ctx.db.update("creative_projects", { id, workspace_id: ctx.workspace.id }, patch);
    revalidate(id);
    return undefined;
  });
}

/** Stores the chosen concept, so slides can be regenerated from it later. */
export async function chooseConcept(id: string, index: number): Promise<ActionResult> {
  return safely(async () => {
    const ctx = await studio();
    const project = await ownProject(ctx, id);
    const concept = project.concepts[z.number().int().min(0).parse(index)];
    if (!concept) throw new ActionError("That concept wasn't found.");
    await ctx.db.update("creative_projects", { id, workspace_id: ctx.workspace.id }, { concept, theme: concept.theme });
    return undefined;
  });
}

const MAX_THUMBNAIL = 400_000;

/**
 * Autosave from the editor. `baseVersion` guards against two tabs overwriting each other: the save
 * is refused if someone else saved a newer version in the meantime.
 */
export async function saveCreativeSlides(id: string, raw: { slides: unknown; thumbnail?: string; baseVersion: number; snapshot?: string }): Promise<ActionResult<{ version: number }>> {
  return safely(async () => {
    const ctx = await studio();
    const project = await ownProject(ctx, id);
    const slides = slidesSchema.parse(raw.slides) as Slide[];
    const baseVersion = z.number().int().parse(raw.baseVersion);
    if (project.version > baseVersion) throw new ActionError("This carousel was changed somewhere else. Reload to see the latest version.");
    await checkRefs(ctx, { assetIds: referencedAssets(slides) });
    const thumbnail = typeof raw.thumbnail === "string" && raw.thumbnail.startsWith("data:image/jpeg;base64,") && raw.thumbnail.length < MAX_THUMBNAIL ? raw.thumbnail : undefined;
    const version = raw.snapshot ? project.version + 1 : project.version;
    await ctx.db.update("creative_projects", { id, workspace_id: ctx.workspace.id }, { slides, version, ...(thumbnail ? { thumbnail } : {}) });
    if (raw.snapshot) {
      await ctx.db.insert("creative_versions", { workspace_id: ctx.workspace.id, project_id: id, version, slides, note: z.string().trim().max(160).parse(raw.snapshot), created_by: ctx.user.id });
    }
    revalidatePath("/app/creative");
    return { version };
  });
}

export async function restoreCreativeVersion(projectId: string, versionId: string): Promise<ActionResult<{ slides: Slide[]; version: number }>> {
  return safely(async () => {
    const ctx = await studio();
    const project = await ownProject(ctx, projectId);
    const saved = await ctx.db.one<{ slides: Slide[]; version: number }>("creative_versions", { id: uuid.parse(versionId), project_id: project.id, workspace_id: ctx.workspace.id });
    if (!saved) throw new ActionError("That version wasn't found.");
    const version = project.version + 1;
    await ctx.db.update("creative_projects", { id: project.id, workspace_id: ctx.workspace.id }, { slides: saved.slides, version });
    await ctx.db.insert("creative_versions", { workspace_id: ctx.workspace.id, project_id: project.id, version, slides: saved.slides, note: `Restored version ${saved.version}`, created_by: ctx.user.id });
    revalidate(project.id);
    return { slides: saved.slides, version };
  });
}

/**
 * Copies a project. With a different format, every slide is laid out again for that platform
 * (not cropped), keeping the words and images.
 */
export async function duplicateCreativeProject(id: string, format?: string): Promise<ActionResult<{ id: string }>> {
  return safely(async () => {
    const ctx = await studio();
    const project = await ownProject(ctx, id);
    const target = format ? formatId.parse(format) : project.format;
    let slides = project.slides;
    if (target !== project.format) {
      const brand = await brandBundle(ctx.db, ctx.workspace.id, project.brand_kit_id, ctx.business!);
      const assets = await loadAssets(ctx.db, ctx.workspace.id, [...referencedAssets(slides), ...(brand.kit?.logo_asset_id ? [brand.kit.logo_asset_id] : [])]);
      slides = recompose(slides, { format: target, theme: project.theme, colors: brand.colors, brand: brand.compose, assets: assetInfo(assets) }).slice(0, FORMATS[target].maxSlides);
    }
    const name = target === project.format ? `${project.name} (copy)` : `${project.name} (${FORMATS[target].short})`;
    const { id: _id, created_at: _c, updated_at: _u, ...rest } = project;
    void _id; void _c; void _u;
    const [copy] = await ctx.db.insert<{ id: string }>("creative_projects", { ...rest, name: name.slice(0, 140), format: target, slides, version: 1, favorite: false, status: "draft", thumbnail: target === project.format ? project.thumbnail : "", workspace_id: ctx.workspace.id, created_by: ctx.user.id });
    revalidate();
    return { id: copy.id };
  });
}

export async function deleteCreativeProject(id: string): Promise<ActionResult> {
  return safely(async () => {
    const ctx = await studio();
    const project = await ownProject(ctx, id);
    await ctx.db.remove("creative_projects", { id: project.id, workspace_id: ctx.workspace.id });
    await logActivity(ctx, { action: "creative.deleted", summary: `Deleted the carousel "${project.name}"`, entityType: "creative_project" });
    revalidate();
    return undefined;
  });
}

// Templates -------------------------------------------------------------------------

export async function saveCreativeTemplate(projectId: string, name: string): Promise<ActionResult<{ id: string }>> {
  return safely(async () => {
    const ctx = await studio();
    const project = await ownProject(ctx, projectId);
    if (!project.slides.length) throw new ActionError("Generate or add slides first.");
    const design = { layouts: project.slides.map((s) => ({ role: s.role, layout: s.layout })), slides: project.slides };
    const [template] = await ctx.db.insert<{ id: string }>("creative_templates", { workspace_id: ctx.workspace.id, name: z.string().trim().min(1).max(120).parse(name), source_project_id: project.id, format: project.format, theme: project.theme, design, created_by: ctx.user.id });
    revalidate();
    return { id: template.id };
  });
}

export async function updateCreativeTemplate(id: string, raw: unknown): Promise<ActionResult> {
  return safely(async () => {
    const ctx = await studio();
    const patch = parsePatch(z.object({ name: z.string().trim().min(1).max(120), favorite: z.boolean() }), raw);
    if (!(await ctx.db.one("creative_templates", { id: uuid.parse(id), workspace_id: ctx.workspace.id }))) throw new ActionError("That template wasn't found.");
    if (Object.keys(patch).length) await ctx.db.update("creative_templates", { id, workspace_id: ctx.workspace.id }, patch);
    revalidate();
    return undefined;
  });
}

export async function deleteCreativeTemplate(id: string): Promise<ActionResult> {
  return safely(async () => {
    const ctx = await studio();
    await ctx.db.remove("creative_templates", { id: uuid.parse(id), workspace_id: ctx.workspace.id });
    revalidate();
    return undefined;
  });
}

/** Starts a new project with a saved design: same layouts and styling, ready for new words. */
export async function createFromTemplate(templateId: string): Promise<ActionResult<{ id: string }>> {
  return safely(async () => {
    const ctx = await studio();
    const template = await ctx.db.one<{ id: string; name: string; format: string; theme: string; design: { slides: Slide[] } }>("creative_templates", { id: uuid.parse(templateId), workspace_id: ctx.workspace.id });
    if (!template) throw new ActionError("That template wasn't found.");
    const slides = template.design.slides.map((s) => ({ ...s, id: crypto.randomUUID(), layers: s.layers.map((l) => ({ ...l, id: l.id.replace(s.id, "") })) }))
      .map((s) => ({ ...s, layers: s.layers.map((l) => ({ ...l, id: `${s.id}${l.id}` })) }));
    const [project] = await ctx.db.insert<{ id: string }>("creative_projects", { workspace_id: ctx.workspace.id, name: `${template.name} (new)`.slice(0, 140), source: "format", objective: "product_awareness", format: template.format, theme: template.theme, slides, brief: { ...briefSchema.parse({}), templateId: template.id }, created_by: ctx.user.id });
    revalidate();
    return { id: project.id };
  });
}

// Brand kits ------------------------------------------------------------------------

const brandKitSchema = z.object({
  name: z.string().trim().min(1, "Name the brand kit.").max(80),
  logo_asset_id: uuid.nullable().default(null),
  colors: z.object({ primary: hex, secondary: hex, accent: hex, background: hex, text: hex }),
  heading_font: fontId.default("bricolage"),
  body_font: fontId.default("geist"),
  visual_style: z.enum(["bold", "minimal", "editorial", "playful", "premium", "technical"]).default("bold"),
  background_pref: z.enum(["solid", "gradient", "image", "pattern"]).default("solid"),
  image_pref: z.enum(["screenshots", "photos", "illustrations", "none"]).default("screenshots"),
  guidelines: z.string().trim().max(3000).default(""),
  is_default: z.boolean().default(false),
});

export async function saveBrandKit(id: string | null, raw: unknown): Promise<ActionResult<{ id: string }>> {
  return safely(async () => {
    const ctx = await studio();
    const ws = ctx.workspace.id;
    const data = id ? parsePatch(brandKitSchema, raw) : brandKitSchema.parse(raw);
    if (data.logo_asset_id) {
      const [logo] = await loadAssets(ctx.db, ws, [data.logo_asset_id]);
      if (!logo) throw new ActionError("That logo wasn't found.");
    }
    const existing = await ctx.db.select<{ id: string }>("brand_kits", { where: { workspace_id: ws } });
    // The first kit is the default, so it's applied automatically.
    if (!id && !existing.length) data.is_default = true;
    if (data.is_default) for (const kit of existing) if (kit.id !== id) await ctx.db.update("brand_kits", { id: kit.id, workspace_id: ws }, { is_default: false });
    let kitId = id;
    if (id) {
      if (!existing.some((k) => k.id === id)) throw new ActionError("That brand kit wasn't found.");
      await ctx.db.update("brand_kits", { id, workspace_id: ws }, data);
    } else {
      if (existing.length >= 20) throw new ActionError("A workspace can have up to 20 brand kits.");
      const [kit] = await ctx.db.insert<{ id: string }>("brand_kits", { ...data, workspace_id: ws });
      kitId = kit.id;
    }
    revalidate();
    return { id: kitId! };
  });
}

export async function deleteBrandKit(id: string): Promise<ActionResult> {
  return safely(async () => {
    const ctx = await studio();
    await ctx.db.remove("brand_kits", { id: uuid.parse(id), workspace_id: ctx.workspace.id });
    revalidate();
    return undefined;
  });
}

// Assets ----------------------------------------------------------------------------

export async function describeCreativeAsset(id: string, description: string): Promise<ActionResult> {
  return safely(async () => {
    const ctx = await studio();
    const [asset] = await loadAssets(ctx.db, ctx.workspace.id, [uuid.parse(id)]);
    if (!asset) throw new ActionError("That image wasn't found.");
    await ctx.db.update("creative_assets", { id: asset.id, workspace_id: ctx.workspace.id }, { description: z.string().trim().max(400).parse(description) });
    revalidate();
    return undefined;
  });
}

export async function deleteCreativeAsset(id: string): Promise<ActionResult> {
  return safely(async () => {
    const ctx = await studio();
    const [asset] = await loadAssets(ctx.db, ctx.workspace.id, [uuid.parse(id)]);
    if (!asset) throw new ActionError("That image wasn't found.");
    await ctx.db.remove("creative_assets", { id: asset.id, workspace_id: ctx.workspace.id });
    await removeFile(asset.storage_path).catch((error) => console.error("Couldn't remove a creative file:", error.message));
    revalidate();
    return undefined;
  });
}

// Planning and campaigns -------------------------------------------------------------

/**
 * Adds a task to post the carousel. Growth OS doesn't publish to social platforms, so the task
 * lists what to do by hand.
 */
export async function planCreativePost(id: string, dueDate: string | null): Promise<ActionResult<{ href: string }>> {
  return safely(async () => {
    const ctx = await studio();
    const project: CreativeProject = await ownProject(ctx, id);
    const platform = FORMATS[project.format].platform === "tiktok" ? "TikTok" : "Instagram";
    const due = dueDate ? z.string().regex(/^\d{4}-\d{2}-\d{2}$/).parse(dueDate) : null;
    await ctx.db.insert("tasks", {
      workspace_id: ctx.workspace.id,
      title: `Post "${project.name}" on ${platform}`.slice(0, 300),
      description: [`1. Open the carousel in the Creative Studio: /app/creative/${project.id}`, "2. Export it as a ZIP of images.", `3. Post the images in order on ${platform}, with the caption from the project.`, "4. Note the date you posted it, so results can be compared later."].join("\n"),
      priority: "medium",
      due_date: due,
      related_module: "creative",
      expected_outcome: project.concept?.objective ?? "",
      created_by: ctx.user.id,
    });
    revalidatePath("/app/tasks");
    return { href: "/app/tasks" };
  });
}
