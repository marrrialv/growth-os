import "server-only";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { isSupabaseConfigured } from "@/lib/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/** File storage: the private Supabase bucket in production, a local folder in local mode. Paths are always server-generated. */

const BUCKET = "workspace-files";
const LOCAL_ROOT = path.join(process.cwd(), ".data", "uploads");

export async function putFile(storagePath: string, bytes: Buffer, contentType: string) {
  if (isSupabaseConfigured) {
    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.storage.from(BUCKET).upload(storagePath, bytes, { contentType, upsert: false });
    if (error) throw new Error(error.message);
    return;
  }
  const target = path.join(LOCAL_ROOT, storagePath);
  await mkdir(path.dirname(target), { recursive: true });
  await writeFile(target, bytes);
}

export async function getFile(storagePath: string): Promise<Buffer> {
  if (isSupabaseConfigured) {
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase.storage.from(BUCKET).download(storagePath);
    if (error || !data) throw new Error(error?.message ?? "File not found");
    return Buffer.from(await data.arrayBuffer());
  }
  return readFile(path.join(LOCAL_ROOT, storagePath));
}

export async function removeFile(storagePath: string) {
  if (isSupabaseConfigured) {
    const supabase = await createSupabaseServerClient();
    await supabase.storage.from(BUCKET).remove([storagePath]);
    return;
  }
  await rm(path.join(LOCAL_ROOT, storagePath), { force: true });
}
