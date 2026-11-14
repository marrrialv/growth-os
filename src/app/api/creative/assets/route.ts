import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { minimumPlanFor, planHasFeature } from "@/lib/billing/plans";
import { MAX_IMAGE_BYTES, storeImage } from "@/lib/creative/server";
import type { AssetKind } from "@/lib/creative/types";
import { allowRequest } from "@/lib/rate-limit";
import { removeFile } from "@/lib/storage";
import { loadWorkspaceContext } from "@/lib/workspace";

const KINDS: AssetKind[] = ["screenshot", "inspiration", "logo", "photo"];
const PER_WORKSPACE = 500;

/** Uploads an image for the Creative Studio. Every file is decoded and re-encoded before it's stored. */
export async function POST(request: Request) {
  const ctx = await loadWorkspaceContext();
  if (ctx === "no-user" || ctx === "no-workspace") return NextResponse.json({ error: "Please sign in again." }, { status: 401 });
  if (ctx.role === "viewer") return NextResponse.json({ error: "You have view-only access to this workspace." }, { status: 403 });
  if (!planHasFeature(ctx.plan, "creative_studio")) return NextResponse.json({ error: `The Creative Studio is available on the ${minimumPlanFor("creative_studio").name} plan and above.` }, { status: 403 });
  if (!(await allowRequest(`creative-upload:${ctx.user.id}`, 60, 3600))) return NextResponse.json({ error: "That's a lot of uploads. Please wait a while." }, { status: 429 });

  const declared = Number(request.headers.get("content-length") ?? 0);
  if (declared > MAX_IMAGE_BYTES + 100_000) return NextResponse.json({ error: "Images can be up to 12 MB." }, { status: 413 });

  const form = await request.formData().catch(() => null);
  const file = form?.get("file");
  const kind = String(form?.get("kind") ?? "") as AssetKind;
  const description = String(form?.get("description") ?? "").trim().slice(0, 400);
  if (!(file instanceof File)) return NextResponse.json({ error: "Choose an image to upload." }, { status: 400 });
  if (!KINDS.includes(kind)) return NextResponse.json({ error: "Say what the image is." }, { status: 400 });

  const existing = await ctx.db.select<{ id: string }>("creative_assets", { where: { workspace_id: ctx.workspace.id }, columns: ["id"], limit: PER_WORKSPACE });
  if (existing.length >= PER_WORKSPACE) return NextResponse.json({ error: `A workspace can store up to ${PER_WORKSPACE} images. Delete some you no longer need.` }, { status: 400 });

  let row: Awaited<ReturnType<typeof storeImage>>;
  try {
    row = await storeImage(ctx.workspace.id, kind, file.name, Buffer.from(await file.arrayBuffer()), ctx.user.id, { description });
  } catch (error) {
    return NextResponse.json({ error: (error as Error).message || "That image couldn't be read." }, { status: 400 });
  }
  try {
    const [asset] = await ctx.db.insert<Record<string, unknown>>("creative_assets", row);
    const { storage_path: _path, ...safe } = asset;
    void _path;
    revalidatePath("/app/creative");
    return NextResponse.json({ ok: true, asset: safe });
  } catch (error) {
    console.error("Creative upload failed:", (error as Error).message);
    await removeFile(row.storage_path).catch(() => {});
    return NextResponse.json({ error: "The upload failed. Please try again." }, { status: 500 });
  }
}
