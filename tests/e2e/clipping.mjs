// Checks that scroll-pinned homepage sections aren't cut off at common window sizes: node tests/e2e/clipping.mjs
import { chromium } from "playwright";
import { BASE, SHOTS } from "./lib.mjs";

const SIZES = [[1920, 642], [1920, 900], [1536, 730], [1440, 780], [1366, 650], [1280, 600], [1024, 700], [1280, 560], [390, 844], [390, 667]];
const browser = await chromium.launch({ channel: process.env.PW_CHANNEL || "chrome", headless: true });
let failed = 0;

for (const [width, height] of SIZES) {
  const page = await browser.newPage({ viewport: { width, height } });
  await page.goto(`${BASE}/`, { waitUntil: "load", timeout: 90000 });
  await page.waitForTimeout(1200);

  // Beginner section: scroll until its button is on screen, then require the whole button to be visible.
  const button = page.getByRole("link", { name: "Show me where to start" });
  await button.evaluate((el) => el.scrollIntoView({ block: "center", behavior: "instant" }));
  await page.waitForTimeout(700);
  const lost = await button.evaluate((el) => {
    const box = el.getBoundingClientRect();
    let clip = window.innerHeight;
    for (let p = el.parentElement; p; p = p.parentElement) {
      if (getComputedStyle(p).overflow === "hidden") clip = Math.min(clip, p.getBoundingClientRect().bottom);
    }
    return { bottom: Math.round(box.bottom), clip: Math.round(clip) };
  });

  // While pinned, the heading must clear the nav and the button must fit on screen.
  const pinCheck = await page.evaluate(() => {
    const section = document.querySelector("#start-here");
    const top = section.getBoundingClientRect().top + window.scrollY;
    window.scrollTo({ top: top + (section.offsetHeight - window.innerHeight) * 0.5, behavior: "instant" });
    return true;
  });
  await page.waitForTimeout(700);
  const pinnedFit = await page.evaluate(() => {
    const section = document.querySelector("#start-here");
    const link = [...section.querySelectorAll("a")].find((a) => a.textContent.includes("Show me where to start")).getBoundingClientRect();
    const heading = section.querySelector("h2").getBoundingClientRect();
    return { pinned: section.offsetHeight > window.innerHeight * 2, headingTop: Math.round(heading.top), buttonBottom: Math.round(link.bottom), inner: window.innerHeight };
  });
  const fitOk = !pinCheck || !pinnedFit.pinned || (pinnedFit.headingTop >= 64 && pinnedFit.buttonBottom <= pinnedFit.inner);

  // Scanner: its browser mock must fit below the nav and above the bottom edge.
  const scanner = await page.evaluate(() => {
    const url = [...document.querySelectorAll("span")].find((s) => s.textContent.includes("nudgebill.example") && s.closest(".panel"));
    const panel = url.closest(".panel");
    const section = panel.closest("section");
    const top = section.getBoundingClientRect().top + window.scrollY;
    window.scrollTo({ top: top + (section.offsetHeight - window.innerHeight) * 0.4, behavior: "instant" });
    return true;
  });
  await page.waitForTimeout(800);
  const scan = await page.evaluate(() => {
    const url = [...document.querySelectorAll("span")].find((s) => s.textContent.includes("nudgebill.example") && s.closest(".panel"));
    const box = url.closest(".panel").getBoundingClientRect();
    const heading = url.closest("section").querySelector("h2").getBoundingClientRect();
    return { top: Math.round(box.top), bottom: Math.round(box.bottom), headingTop: Math.round(heading.top), inner: window.innerHeight };
  });
  await page.screenshot({ path: `${SHOTS}/clip-scanner-${width}x${height}.png` });

  const lostOk = lost.bottom <= lost.clip;
  const pinnedScanner = width >= 768 && height >= 780;
  const scanOk = !pinnedScanner || (scan.top >= 70 && scan.bottom <= scan.inner);
  if (!lostOk || !scanOk || !fitOk) failed += 1;
  console.log(`${width}x${height}`, lostOk ? "ok  " : "CLIP", "button", lost, scanOk ? "ok  " : "CLIP", "scanner", scan, fitOk ? "ok  " : "CLIP", "pinned", pinnedFit, scanner ? "" : "");
  await page.close();
}
await browser.close();
process.exit(failed ? 1 : 0);
