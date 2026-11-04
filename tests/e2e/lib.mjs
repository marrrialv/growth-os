import { mkdirSync } from "node:fs";
import path from "node:path";
import { chromium } from "playwright";

export const BASE = process.env.BASE_URL || "http://localhost:3000";
export const SHOTS = process.env.SHOTS_DIR || path.join(process.cwd(), ".data", "shots");
mkdirSync(SHOTS, { recursive: true });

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
