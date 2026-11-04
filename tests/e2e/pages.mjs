// Screenshots the public pages: node tests/e2e/pages.mjs
import { BASE, launch, shot } from "./lib.mjs";

const { browser, page, errors } = await launch();
await page.goto(`${BASE}/`, { waitUntil: "networkidle", timeout: 90000 });
await page.waitForTimeout(1500);
await shot(page, "home-hero");
for (const [i, y] of [950, 1800, 2700, 3600].entries()) {
  await page.evaluate((top) => window.scrollTo(0, top), y);
  await page.waitForTimeout(1100);
  await shot(page, `home-${i + 1}`);
}
for (const p of ["features", "pricing", "login", "signup"]) {
  await page.goto(`${BASE}/${p}`, { waitUntil: "networkidle", timeout: 90000 });
  await page.waitForTimeout(600);
  await shot(page, p);
}
console.log("errors:", errors.length ? errors : "none");
await browser.close();
