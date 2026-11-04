import "server-only";
import { createClient } from "@supabase/supabase-js";
import { isSupabaseConfigured, publicEnv, serverEnv } from "@/lib/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { PgliteDb } from "./pglite";
import { SupabaseDb } from "./supabase";
import type { Db } from "./types";

export type { Db, Where } from "./types";
export { DbError } from "./types";

/** A database handle that runs as the signed-in user, under RLS. */
export async function getUserDb(userId: string): Promise<Db> {
  if (!isSupabaseConfigured) return new PgliteDb(userId);
  return new SupabaseDb(await createSupabaseServerClient());
}

/**
 * Bypasses RLS. Only for server-owned writes: subscriptions, usage, generation logs,
 * notifications and webhooks. Never pass user-chosen workspace ids here unchecked.
 */
export function getAdminDb(): Db {
  if (!isSupabaseConfigured) return new PgliteDb(null);
  const key = serverEnv().supabaseServiceRoleKey;
  if (!key) throw new Error("SUPABASE_SERVICE_ROLE_KEY is required when Supabase is configured.");
  return new SupabaseDb(
    createClient(publicEnv.supabaseUrl, key, { auth: { persistSession: false, autoRefreshToken: false } }),
  );
}
