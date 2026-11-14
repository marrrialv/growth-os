import "server-only";
import { randomUUID } from "node:crypto";
import sharp from "sharp";
import { getAdminDb, type Db } from "@/lib/db";
import type { BusinessProfile } from "@/lib/domain";
import { getFile, putFile } from "@/lib/storage";
import { hostnameOf } from "@/lib/utils";
import { distinctColors, rgbToHex } from "./color";
import { FORMATS } from "./formats";
import { generateImage, imageProviderName, type ImageSize } from "./image-provider";
import type { AssetInfo, ComposeBrand } from "./layout";
import type { AssetKind, BrandKit, CreativeAsset, CreativeProject, FormatId } from "./types";
import { DEFAULT_COLORS } from "./types";
import { currentPeriodMonth } from "@/lib/workspace";

export const MAX_IMAGE_BYTES = 12 * 1024 * 1024;
const MAX_DIMENSION = 2400;
const IMAGE_TYPES = new Set(["png", "jpeg", "webp"]);

export async function loadProject(db: Db, workspaceId: string, id: string) {
  return db.one<CreativeProject>("creative_projects", { id, workspace_id: workspaceId });
}

export async function loadBrandKit(db: Db, workspaceId: string, id: string | null) {
  if (id) {
    const kit = await db.one<BrandKit>("brand_kits", { id, workspace_id: workspaceId });
    if (kit) return kit;
  }
  const [fallback] = await db.select<BrandKit>("brand_kits", { where: { workspace_id: workspaceId }, order: [{ column: "is_default", ascending: false }, { column: "created_at" }], limit: 1 });
  return fallback ?? null;
}

export type BrandBundle = { kit: BrandKit | null; compose: ComposeBrand; colors: BrandKit["colors"]; fonts: { heading: string; body: string }; voice: string; guidelines: string };

/** Everything the studio needs to know about how this brand looks and sounds. */
export async function brandBundle(db: Db, workspaceId: string, kitId: string | null, business: BusinessProfile): Promise<BrandBundle> {
  const kit = await loadBrandKit(db, workspaceId, kitId);
  const profile = await db.one<{ voice: string; guidelines: string }>("brand_profiles", { workspace_id: workspaceId });
  const colors = { ...DEFAULT_COLORS, ...(kit?.colors ?? {}) };
  return {
    kit,
    colors,
    fonts: { heading: kit?.heading_font ?? "bricolage", body: kit?.body_font ?? "geist" },
    compose: { colors, logoAssetId: kit?.logo_asset_id ?? null, handle: business.website_url ? hostnameOf(business.website_url) : "" },
    voice: profile?.voice ?? "",
    guidelines: [kit?.guidelines, profile?.guidelines].filter(Boolean).join("\n"),
  };
}

export async function loadAssets(db: Db, workspaceId: string, ids: string[]) {
  const unique = [...new Set(ids.filter(Boolean))];
  if (!unique.length) return [] as (CreativeAsset & { storage_path: string })[];
  return db.select<CreativeAsset & { storage_path: string }>("creative_assets", { where: { workspace_id: workspaceId, id: unique } });
}

export function assetInfo(assets: { id: string; kind: AssetKind; width: number; height: number }[]): AssetInfo {
  return Object.fromEntries(assets.map((a) => [a.id, { kind: a.kind, width: a.width, height: a.height }]));
}

/** A downscaled copy for the model to look at. Smaller images cost less and are read just as well. */
export async function imageForModel(storagePath: string) {
  const bytes = await getFile(storagePath);
  const data = await sharp(bytes).rotate().resize({ width: 1400, height: 1400, fit: "inside", withoutEnlargement: true }).jpeg({ quality: 82 }).toBuffer();
  return { mediaType: "image/jpeg" as const, data: data.toString("base64") };
}

/** Decodes an upload for real: the declared type and the file name are never trusted. */
export async function inspectImage(bytes: Buffer) {
  if (bytes.length === 0) throw new Error("That file is empty.");
  if (bytes.length > MAX_IMAGE_BYTES) throw new Error("Images can be up to 12 MB.");
  let meta: Awaited<ReturnType<ReturnType<typeof sharp>["metadata"]>>;
  try {
    meta = await sharp(bytes).metadata();
  } catch {
    throw new Error("That file isn't a readable image.");
  }
  if (!meta.format || !IMAGE_TYPES.has(meta.format) || !meta.width || !meta.height) throw new Error("Upload a PNG, JPEG or WebP image.");
  if (meta.width < 64 || meta.height < 64) throw new Error("That image is too small to use.");
  // Re-encode: strips metadata (including location), applies rotation, and caps the size.
  const pipeline = sharp(bytes).rotate().resize({ width: MAX_DIMENSION, height: MAX_DIMENSION, fit: "inside", withoutEnlargement: true });
  const keepPng = meta.format === "png" && (meta.hasAlpha ?? false);
  const out = keepPng ? await pipeline.png({ compressionLevel: 9 }).toBuffer({ resolveWithObject: true }) : await pipeline.jpeg({ quality: 90, mozjpeg: true }).toBuffer({ resolveWithObject: true });
  return { bytes: out.data, width: out.info.width, height: out.info.height, mime: keepPng ? "image/png" : "image/jpeg", ext: keepPng ? "png" : "jpg" };
}

/** The image's dominant colors, measured from its pixels. */
export async function extractPalette(bytes: Buffer) {
  const { data, info } = await sharp(bytes).resize(48, 48, { fit: "cover" }).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const buckets = new Map<string, { n: number; r: number; g: number; b: number }>();
  for (let i = 0; i < data.length; i += info.channels) {
    const [r, g, b] = [data[i], data[i + 1], data[i + 2]];
    const key = `${r >> 5}-${g >> 5}-${b >> 5}`;
    const bucket = buckets.get(key) ?? { n: 0, r: 0, g: 0, b: 0 };
    bucket.n += 1;
    bucket.r += r;
    bucket.g += g;
    bucket.b += b;
    buckets.set(key, bucket);
  }
  const ranked = [...buckets.values()].sort((a, b) => b.n - a.n).map((x) => rgbToHex(x.r / x.n, x.g / x.n, x.b / x.n));
  return distinctColors(ranked, 6);
}

export async function storeImage(workspaceId: string, kind: AssetKind, name: string, bytes: Buffer, userId: string, extra: { description?: string; generation?: { provider: string; prompt: string } } = {}) {
  const image = await inspectImage(bytes);
  const palette = await extractPalette(image.bytes);
  const storagePath = `${workspaceId}/creative/${randomUUID()}.${image.ext}`;
  await putFile(storagePath, image.bytes, image.mime);
  return {
    workspace_id: workspaceId,
    kind,
    name: name.replace(/[^\w.\- ]+/g, "_").slice(0, 120) || "image",
    storage_path: storagePath,
    mime_type: image.mime,
    width: image.width,
    height: image.height,
    size_bytes: image.bytes.length,
    palette,
    description: extra.description ?? "",
    generation: extra.generation ?? null,
    created_by: userId,
  };
}

const IMAGE_CREDITS = 2;

/**
 * Generates a background image when a provider is configured. Credits are reserved first and
 * returned if it fails. Returns null, never throws, so a carousel still saves without the image.
 */
export async function maybeGenerateBackground(db: Db, workspaceId: string, userId: string, prompt: string, format: FormatId, allowance: number) {
  if (!imageProviderName() || !prompt.trim()) return null;
  const admin = getAdminDb();
  const ledgerId = await admin.rpc<string | null>("reserve_credits", { p_workspace: workspaceId, p_user: userId, p_workflow: "image_generation", p_credits: IMAGE_CREDITS, p_allowance: allowance, p_period: currentPeriodMonth() });
  if (!ledgerId) return null;
  try {
    const size: ImageSize = FORMATS[format].height > FORMATS[format].width ? "portrait" : "square";
    const result = await generateImage(prompt, size);
    const row = await storeImage(workspaceId, "generated", "AI background", result.bytes, userId, { description: `AI-generated: ${prompt.slice(0, 200)}`, generation: { provider: result.provider, prompt } });
    const [asset] = await db.insert<CreativeAsset & { storage_path: string }>("creative_assets", row);
    return asset;
  } catch (error) {
    console.error("Background generation failed:", (error as Error).message);
    await admin.remove("usage_ledger", { id: ledgerId }).catch(() => {});
    return null;
  }
}
