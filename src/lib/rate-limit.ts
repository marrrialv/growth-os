import "server-only";
import { headers } from "next/headers";
import { getAdminDb } from "@/lib/db";

/** Shared across server instances, because it's stored in the database. Returns false once the limit is passed. */
export async function allowRequest(key: string, limit: number, windowSeconds: number) {
  // Everything on a development machine shares one address, so limits are looser there. Production uses the real ones.
  const allowed = process.env.NODE_ENV === "production" ? limit : limit * 50;
  try {
    return await getAdminDb().rpc<boolean>("hit_rate_limit", { p_key: key, p_limit: allowed, p_window_seconds: windowSeconds });
  } catch (error) {
    // A limiter outage shouldn't lock everyone out; the failure is logged for follow-up.
    console.error("Rate limiter unavailable:", (error as Error).message);
    return true;
  }
}

export async function clientIp() {
  const h = await headers();
  return h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || "unknown";
}
