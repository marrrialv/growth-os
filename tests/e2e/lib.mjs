import { existsSync, mkdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { chromium } from "playwright";

export const BASE = process.env.BASE_URL || "http://localhost:3000";
export const SHOTS = process.env.SHOTS_DIR || path.join(process.cwd(), ".data", "shots");
mkdirSync(SHOTS, { recursive: true });

/**
 * These walkthroughs sign up through the form, which on a real Supabase project would create
 * accounts and send emails to fake addresses. They need local mode, unless a run sets its own database.
 */
export function requireLocalMode() {
  const settings = existsSync(".env.local") ? readFileSync(".env.local", "utf8") : "";
  if (/^NEXT_PUBLIC_SUPABASE_URL=\s*\S/m.test(settings) && !process.env.PGLITE_DATA_DIR) {
    console.error("This test signs up with fake emails, so it won't run against your real Supabase project.\nComment out the Supabase lines in .env.local and restart the server to use local mode, or run tests/e2e/supabase-live.mjs.");
    process.exit(2);
  }
}

/** Uses the machine's Chrome, so no separate browser download is needed. */
export async function launch({ width = 1440, height = 900 } = {}) {
  const browser = await chromium.launch({ channel: process.env.PW_CHANNEL || "chrome", headless: true });
  const context = await browser.newContext({ viewport: { width, height } });
  const page = await context.newPage();
  const errors = [];
  page.on("response", (r) => {
    if (r.status() >= 400) errors.push(`http ${r.status()}: ${r.request().method()} ${r.url()}`);
  });
  page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(`console: ${m.text().slice(0, 300)}`);
  });
  return { browser, context, page, errors };
}

export async function shot(page, name, opts = {}) {
  const file = path.join(SHOTS, `${name}.png`);
  await page.screenshot({ path: file, ...opts });
  console.log(`shot ${file}`);
}
