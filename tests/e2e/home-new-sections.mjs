// Screenshots the beginner section at several scroll points, and the content example: node tests/e2e/home-new-sections.mjs
import { BASE, launch, shot } from "./lib.mjs";

const { browser, page, errors } = await launch();
await page.goto(`${BASE}/`, { waitUntil: "load", timeout: 90000 });
await page.waitForTimeout(2200);
await shot(page, "n-hero");

const top = await page.evaluate(() => document.querySelector("#start-here").getBoundingClientRect().top + window.scrollY);
const span = await page.evaluate(() => document.querySelector("#start-here").offsetHeight - window.innerHeight);
for (const [name, f] of [["n-lost-start", 0.02], ["n-lost-mid", 0.5], ["n-lost-end", 0.99]]) {
  await page.evaluate((y) => window.scrollTo({ top: y, behavior: "instant" }), top + span * f);
  await page.waitForTimeout(1500);
  await shot(page, name);
}

await page.evaluate(() => {
  const h = [...document.querySelectorAll("h2")].find((e) => e.textContent.includes("Never wonder"));
  window.scrollTo({ top: h.getBoundingClientRect().top + window.scrollY - 90, behavior: "instant" });
});
await page.waitForTimeout(1200);
await page.getByRole("button", { name: "Next slide" }).first().click();
await page.getByRole("tab", { name: "Images" }).click();
await page.getByText("Shoot it on your phone").waitFor();
await page.waitForTimeout(700);
await shot(page, "n-blueprint");

await page.setViewportSize({ width: 390, height: 844 });
await page.goto(`${BASE}/`, { waitUntil: "load", timeout: 90000 });
await page.waitForTimeout(1500);
await shot(page, "n-m-hero");
await page.evaluate(() => document.querySelector("#start-here").scrollIntoView({ behavior: "instant" }));
await page.waitForTimeout(1200);
await shot(page, "n-m-lost");
const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
const height = await page.evaluate(() => document.documentElement.scrollHeight);
console.log("mobile overflow", overflow, "height", height);
console.log("errors:", errors.length ? [...new Set(errors)].map((e) => e.slice(0, 300)) : "none");
await browser.close();
