import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { tick } from "@/lib/automation/engine";
import { getAdminDb } from "@/lib/db";
import { syncDueIntegrations } from "@/lib/integrations/sync";

export const maxDuration = 300;

function authorized(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  const given = Buffer.from(request.headers.get("authorization") ?? "");
  const expected = Buffer.from(`Bearer ${secret}`);
  return given.length === expected.length && timingSafeEqual(given, expected);
}

/** Called on a schedule by the host (see vercel.json). Refuses every request until CRON_SECRET is set. */
export async function GET(request: Request) {
  if (!authorized(request)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const synced = await syncDueIntegrations();
  const automation = await tick();
  // Old rate-limit counters are no longer useful, so the table stays small.
  await getAdminDb().remove("rate_limits", { window_start: { lte: new Date(Date.now() - 86400_000).toISOString() } }).catch((error) => console.error("Could not prune rate limits:", error.message));
  return NextResponse.json({ ok: true, synced, automation });
}
