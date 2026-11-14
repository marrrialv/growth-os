import { NextResponse } from "next/server";
import { z } from "zod";
import { getFile } from "@/lib/storage";
import { loadWorkspaceContext } from "@/lib/workspace";

/**
 * Serves a Creative Studio image to members of its workspace only. Files were re-encoded on upload,
 * so they're plain PNG or JPEG, and the headers stop the browser treating them as anything else.
 */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await loadWorkspaceContext();
  if (ctx === "no-user" || ctx === "no-workspace") return new NextResponse(null, { status: 401 });
  const { id } = await params;
  if (!z.string().uuid().safeParse(id).success) return new NextResponse(null, { status: 404 });
  const asset = await ctx.db.one<{ storage_path: string; mime_type: string }>("creative_assets", { id, workspace_id: ctx.workspace.id });
  if (!asset || !["image/png", "image/jpeg"].includes(asset.mime_type)) return new NextResponse(null, { status: 404 });
  const bytes = await getFile(asset.storage_path).catch(() => null);
  if (!bytes) return new NextResponse(null, { status: 404 });
  return new NextResponse(new Uint8Array(bytes), {
    headers: {
      "Content-Type": asset.mime_type,
      "Content-Disposition": "inline",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; sandbox",
      // Private: never stored by shared caches. Assets never change, so the browser can keep them.
      "Cache-Control": "private, max-age=86400, immutable",
      "Cross-Origin-Resource-Policy": "same-origin",
    },
  });
}
