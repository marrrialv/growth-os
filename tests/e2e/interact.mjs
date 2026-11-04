// Exercises the homepage toys with real input, then checks reduced motion: node tests/e2e/interact.mjs
import { chromium } from "playwright";
import { BASE, launch, shot } from "./lib.mjs";

const { browser, page, errors } = await launch();
page.setDefaultTimeout(15000);
const ok = (m) => console.log("ok  ", m);
await page.goto(`${BASE}/`, { waitUntil: "load", timeout: 90000 });
await page.waitForTimeout(2500);

// Sprout's eyes follow the cursor.
const pupil = page.locator("header ~ div svg[viewBox='0 0 64 74'] circle[cx='24']").first();
await page.mouse.move(100, 100);
await page.waitForTimeout(150);
const a = await pupil.evaluate((e) => e.style.transform);
await page.mouse.move(1300, 800);
await page.waitForTimeout(150);
const b = await pupil.evaluate((e) => e.style.transform);
if (!a || a === b) throw new Error(`pupils did not move: ${a} / ${b}`);
ok("sprout tracks the cursor");

// Logo cloud: logos land around Sprout, and hovering one shows what it writes.
const logo = page.getByRole("button", { name: "TikTok: Short-form video hooks" });
await logo.evaluate((el) => el.scrollIntoView({ block: "center", behavior: "instant" }));
await page.waitForTimeout(2600);
const logoBox = await logo.boundingBox();
await page.mouse.move(logoBox.x + logoBox.width / 2, logoBox.y + logoBox.height / 2, { steps: 6 });
await page.getByText("TikTok: Short-form video hooks").waitFor();
const spread = await page.evaluate(() => {
  const boxes = ["Instagram", "YouTube", "Google Ads", "Mailchimp"].map((n) => document.querySelector(`button[aria-label^="${n}:"]`).getBoundingClientRect());
  return Math.max(...boxes.map((b) => b.left)) - Math.min(...boxes.map((b) => b.left));
});
if (spread < 300) throw new Error(`logos did not spread out: ${spread}`);
await shot(page, "logo-cloud");
await page.mouse.move(20, 20);
ok("logo cloud lands and responds to hover");

// Drag a recommendation onto the board.
const card = page.locator("[class*='cursor-grab']", { hasText: "Rewrite the homepage headline" });
await card.scrollIntoViewIfNeeded();
await page.waitForTimeout(600);
const from = await card.boundingBox();
const to = await page.getByText("drop it here").boundingBox();
await page.mouse.move(from.x + 60, from.y + from.height / 2);
await page.mouse.down();
await page.mouse.move(to.x, to.y, { steps: 14 });
await page.waitForTimeout(120);
await page.mouse.up();
await page.waitForTimeout(600);
if (await page.getByText("drop it here").count()) throw new Error("drag did not land");
await shot(page, "toy-drag");
ok("drag to board");
await page.getByRole("button", { name: "Add Show pricing on the homepage to tasks" }).click();
await page.getByRole("button", { name: "Add Add a real customer photo to tasks" }).click();
await page.getByText("Sprout approves").waitFor();
ok("add button works, empty state shows");

// Studio tone changes the copy.
await page.getByRole("button", { name: "Google ad", exact: true }).click();
await page.getByRole("button", { name: "Bold" }).click();
await page.getByText("Your Wall Can Do More").waitFor();
ok("studio format and tone");

// Plant toy.
await page.getByRole("button", { name: "Run a website audit" }).scrollIntoViewIfNeeded();
for (const t of ["Run a website audit", "Rewrite the headline", "Enter your KPIs", "Launch one campaign", "Review what changed"]) {
  await page.getByRole("button", { name: t }).click();
}
await page.getByText("growth: 5/5").waitFor();
await page.waitForTimeout(900);
await shot(page, "toy-plant");
ok("plant grows");

// Context switcher.
await page.getByRole("button", { name: "conversion", exact: true }).click();
await page.getByText("6 other sources left out").waitFor({ timeout: 8000 });
ok("context terminal switches");

// Chat plays through.
const replay = page.getByRole("button", { name: "Replay" });
await replay.scrollIntoViewIfNeeded();
await page.getByRole("button", { name: "Add to tasks" }).waitFor({ timeout: 12000 });
await page.waitForTimeout(400);
await shot(page, "toy-chat");
ok("chat plays to the recommendation");

console.log("errors:", errors.length ? [...new Set(errors)] : "none");
await browser.close();

// Reduced motion: everything visible with no animation required.
const rb = await chromium.launch({ channel: "chrome", headless: true });
const ctx = await rb.newContext({ reducedMotion: "reduce", viewport: { width: 1440, height: 900 } });
const rp = await ctx.newPage();
const reducedErrors = [];
rp.on("pageerror", (e) => reducedErrors.push(e.message.slice(0, 200)));
await rp.goto(`${BASE}/`, { waitUntil: "load" });
await rp.waitForTimeout(1500);
await rp.getByText("Your Wall Can Do More").count();
await rp.getByRole("button", { name: "Replay" }).scrollIntoViewIfNeeded();
await rp.getByRole("button", { name: "Add to tasks" }).waitFor({ timeout: 4000 });
ok("reduced motion: chat shows immediately");
const moving = await rp.evaluate(() => getComputedStyle(document.querySelector(".marquee")).animationName);
if (moving !== "none") throw new Error("marquee still animates with reduced motion");
ok("reduced motion: marquee stopped");
if (reducedErrors.length) throw new Error(`reduced motion page errors: ${reducedErrors.join(" | ")}`);
ok("reduced motion: no page errors");
await rb.close();
