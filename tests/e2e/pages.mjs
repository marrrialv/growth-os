// Scrolls through the public pages like a visitor and screenshots them: node tests/e2e/pages.mjs
import { BASE, launch, shot } from "./lib.mjs";

const { browser, page, errors } = await launch();
await page.goto(`${BASE}/`, { waitUntil: "load", timeout: 90000 });
await page.waitForTimeout(2500);
await shot(page, "home-00");
const height = await page.evaluate(() => document.documentElement.scrollHeight);
console.log("home height", height);
const stops = 24;
for (let i = 1; i <= stops; i++) {
  await page.evaluate((top) => window.scrollTo({ top, behavior: "instant" }), Math.round((height / stops) * i - 450));
  await page.waitForTimeout(1300);
  await shot(page, `home-${String(i).padStart(2, "0")}`, { scale: "css" });
}
for (const p of ["features", "pricing", "login"]) {
  await page.goto(`${BASE}/${p}`, { waitUntil: "load", timeout: 90000 });
  await page.waitForTimeout(1500);
  await shot(page, p);
}
await page.setViewportSize({ width: 390, height: 844 });
await page.goto(`${BASE}/`, { waitUntil: "load", timeout: 90000 });
await page.waitForTimeout(1500);
await shot(page, "m-hero");
const mh = await page.evaluate(() => document.documentElement.scrollHeight);
const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
console.log("mobile height", mh, "horizontal overflow", overflow);
for (const [i, f] of [0.13, 0.22, 0.38, 0.55, 0.7].entries()) {
  await page.evaluate((top) => window.scrollTo({ top, behavior: "instant" }), Math.round(mh * f));
  await page.waitForTimeout(1200);
  await shot(page, `m-${i}`);
}
console.log("errors:", errors.length ? [...new Set(errors)].map((e) => e.slice(0, 400)) : "none");
await browser.close();
