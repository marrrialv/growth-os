import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { putFile } from "@/lib/storage";
import { MAX_UPLOAD_BYTES, checkUpload } from "@/lib/uploads";
import { loadWorkspaceContext } from "@/lib/workspace";

export async function POST(request: Request) {
  const ctx = await loadWorkspaceContext();
  if (ctx === "no-user" || ctx === "no-workspace") return NextResponse.json({ error: "Please sign in again." }, { status: 401 });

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
  } catch (error) {
    console.error("Upload failed:", error);
    return NextResponse.json({ error: "The upload failed. Please try again." }, { status: 500 });
  }
  revalidatePath("/app/settings");
  return NextResponse.json({ ok: true });
}
