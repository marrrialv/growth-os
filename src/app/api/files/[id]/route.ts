import { NextResponse } from "next/server";
import { z } from "zod";
import { getFile, removeFile } from "@/lib/storage";
import { loadWorkspaceContext } from "@/lib/workspace";

type FileRow = { id: string; name: string; mime_type: string; storage_path: string };

async function findFile(id: string) {
  const ctx = await loadWorkspaceContext();
  if (ctx === "no-user" || ctx === "no-workspace") return { error: NextResponse.json({ error: "Please sign in again." }, { status: 401 }) };
  if (!z.string().uuid().safeParse(id).success) return { error: NextResponse.json({ error: "Not found." }, { status: 404 }) };
  const file = await ctx.db.one<FileRow>("uploaded_files", { id, workspace_id: ctx.workspace.id });
  if (!file) return { error: NextResponse.json({ error: "Not found." }, { status: 404 }) };
  return { ctx, file };
}

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const found = await findFile((await params).id);
  if ("error" in found) return found.error;
  const bytes = await getFile(found.file.storage_path);
  return new NextResponse(new Uint8Array(bytes), {
    headers: {
      "Content-Type": found.file.mime_type,
      // Always a download, so an uploaded file can never run in this origin.
      "Content-Disposition": `attachment; filename="${found.file.name.replace(/"/g, "")}"`,
      "X-Content-Type-Options": "nosniff",
    },
  });
}

export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const found = await findFile((await params).id);
  if ("error" in found) return found.error;
  await removeFile(found.file.storage_path);
  await found.ctx.db.remove("uploaded_files", { id: found.file.id, workspace_id: found.ctx.workspace.id });
  return NextResponse.json({ ok: true });
}
