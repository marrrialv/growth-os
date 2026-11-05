// The homepage orbit: the light must stay with the lit step, and its trail must follow it.
// Needs a running server (npm run dev).
import { BASE, launch, shot } from "./lib.mjs";

const { browser, page, errors } = await launch();
await page.goto(`${BASE}/`, { waitUntil: "load", timeout: 120000 });
const conversion = page.getByRole("button", { name: "Conversion", exact: true });
await conversion.scrollIntoViewIfNeeded();
await page.mouse.move(0, 0);
await page.waitForTimeout(1500);

const NAMES = ["Audit", "Strategist", "Marketing", "Conversion", "Planner", "Analytics"];

const read = () =>
  page.evaluate((names) => {
    const svg = [...document.querySelectorAll("svg")].find((s) => s.querySelector('circle[r="130"]'));
    const dot = (r) => {
      const c = svg.querySelector(`circle[r="${r}"][fill="var(--primary)"]`);
      return Math.atan2(Number(c.getAttribute("cy")) - 250, Number(c.getAttribute("cx")) - 250);
    };
    const lit = names.findIndex((n) => [...document.querySelectorAll("button")].some((b) => b.textContent.trim() === n && b.getAttribute("aria-pressed") === "true"));
    return { head: dot(5), tail: dot(2), lit };
  }, NAMES);

/** Steps around the circle from the top, clockwise: 0 is Audit, 1 is Strategist. */
const toSteps = (angle) => (((angle + Math.PI / 2) / (Math.PI * 2)) * 6 + 6) % 6;
const ahead = (a, b) => ((a - b + 9) % 6) - 3;
const failures = [];

function check(sample, label, maxGap) {
  const head = toSteps(sample.head);
  const gap = (head - sample.lit + 6) % 6;
  if (gap > maxGap) failures.push(`${label}: light at step ${head.toFixed(2)}, but ${NAMES[sample.lit]} (${sample.lit}) is lit`);
  if (ahead(head, toSteps(sample.tail)) <= 0) failures.push(`${label}: the trail is ahead of the light`);
}

// Across more than a full lap, the light is always between the lit step and the next one.
for (let i = 0; i < 40; i++) {
  check(await read(), `lap sample ${i}`, 1.02);
  await page.waitForTimeout(450);
}

// Hovering takes the light to that step and holds it there.
await conversion.hover();
await page.waitForTimeout(1200);
const held = await read();
if (held.lit !== 3) failures.push(`hover: ${NAMES[held.lit]} is lit instead of Conversion`);
if (Math.abs(ahead(toSteps(held.head), 3)) > 0.05) failures.push(`hover: light stopped at step ${toSteps(held.head).toFixed(2)}`);
await page.waitForTimeout(3000);
const still = await read();
if (still.lit !== 3 || Math.abs(ahead(toSteps(still.head), 3)) > 0.05) failures.push("hover: the light didn't stay at Conversion");
await shot(page, "orbit-held");

// Leaving carries on from there, still together.
await page.mouse.move(0, 0);
await page.waitForTimeout(3200);
check(await read(), "after hover", 1.02);

// Scrolling away and back doesn't separate them.
await page.evaluate(() => window.scrollTo(0, 0));
await page.waitForTimeout(5000);
await conversion.scrollIntoViewIfNeeded();
await page.mouse.move(0, 0);
await page.waitForTimeout(800);
check(await read(), "after scrolling back", 1.02);

// A click stays put.
await page.getByRole("button", { name: "Planner", exact: true }).click();
await page.mouse.move(0, 0);
await page.waitForTimeout(4000);
const clicked = await read();
if (clicked.lit !== 4 || Math.abs(ahead(toSteps(clicked.head), 4)) > 0.05) failures.push("click: the light didn't stay at Planner");

await browser.close();
console.log(`Console errors: ${errors.length}`);
errors.slice(0, 5).forEach((e) => console.log(`  ${String(e).slice(0, 200)}`));
console.log(failures.length ? `FAIL\n${failures.join("\n")}` : "Orbit stays in step");
process.exit(failures.length ? 1 : 0);
