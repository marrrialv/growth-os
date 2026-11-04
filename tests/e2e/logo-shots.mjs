// Captures the logo cloud on desktop and mobile, and with reduced motion: node tests/e2e/logo-shots.mjs
import { chromium } from "playwright";
import { BASE, shot } from "./lib.mjs";

const browser = await chromium.launch({ channel: "chrome", headless: true });
const heading = "Write for every platform";
for (const [name, viewport, reducedMotion] of [
  ["logo-desktop", { width: 1440, height: 900 }, "no-preference"],
  ["logo-mobile", { width: 390, height: 844 }, "no-preference"],
  ["logo-reduced", { width: 1440, height: 900 }, "reduce"],
]) {
  const context = await browser.newContext({ viewport, reducedMotion });
  const page = await context.newPage();
  page.on("console", (m) => {
    if (m.type() === "error") console.log(`[${name}] console error:`, m.text().slice(0, 1400));
  });
  page.on("pageerror", (e) => console.log(`[${name}] page error:`, e.message.slice(0, 600)));
  await page.goto(`${BASE}/`, { waitUntil: "load", timeout: 90000 });
  await page.waitForTimeout(1500);
  await page.evaluate((text) => {
    const el = [...document.querySelectorAll("h2")].find((h) => h.textContent.includes(text));
    window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - 90, behavior: "instant" });
  }, heading);
  await page.waitForTimeout(800);
  await page.mouse.wheel(0, viewport.width > 500 ? 240 : 230);
  await page.waitForTimeout(3200);
  await shot(page, name);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  console.log(name, "horizontal overflow", overflow);
  await context.close();
}
await browser.close();
