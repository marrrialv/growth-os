import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { recordKnowledge } from "@/lib/knowledge";
import { allowRequest } from "@/lib/rate-limit";
import { putFile } from "@/lib/storage";
import { MAX_UPLOAD_BYTES, checkUpload } from "@/lib/uploads";
import { loadWorkspaceContext } from "@/lib/workspace";

export async function POST(request: Request) {
  const ctx = await loadWorkspaceContext();
  if (ctx === "no-user" || ctx === "no-workspace") return NextResponse.json({ error: "Please sign in again." }, { status: 401 });

  if (ctx.role === "viewer") return NextResponse.json({ error: "You have view-only access to this workspace." }, { status: 403 });
  if (!(await allowRequest(`upload:${ctx.user.id}`, 30, 3600))) return NextResponse.json({ error: "That's a lot of uploads. Please wait a while." }, { status: 429 });

  const declared = Number(request.headers.get("content-length") ?? 0);
  if (declared > MAX_UPLOAD_BYTES + 100_000) return NextResponse.json({ error: "Files can be up to 10 MB." }, { status: 413 });

  const form = await request.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File)) return NextResponse.json({ error: "Choose a file to upload." }, { status: 400 });

  const bytes = Buffer.from(await file.arrayBuffer());
  const check = checkUpload(file.name, bytes);
  if (!check.ok) return NextResponse.json({ error: check.error }, { status: 400 });

  const storagePath = `${ctx.workspace.id}/${randomUUID()}-${check.safeName}`;
  try {
    await putFile(storagePath, bytes, check.mime);
    await ctx.db.insert("uploaded_files", {
      workspace_id: ctx.workspace.id,
      created_by: ctx.user.id,
      name: check.safeName,
      mime_type: check.mime,
      size_bytes: bytes.length,
      storage_path: storagePath,
      text_excerpt: check.excerpt,
    });
    if (check.excerpt) {
      // The file's text stays untrusted: this records that it exists, and prompts quote it as data.
      await recordKnowledge(ctx.db, ctx.workspace.id, [{
        category: "other",
        statement: `Document on file: ${check.safeName}`,
        evidence: "reported",
        sourceType: "document",
        sourceLabel: check.safeName,
        dedupeKey: `document:${check.safeName}`,
      }], ctx.user.id);
    }
  } catch (error) {
    console.error("Upload failed:", error);
    return NextResponse.json({ error: "The upload failed. Please try again." }, { status: 500 });
  }
  revalidatePath("/app/settings");
  return NextResponse.json({ ok: true });
}
