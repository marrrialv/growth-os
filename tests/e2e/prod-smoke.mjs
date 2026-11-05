// Smoke test for a production build in local mode. See README for how to start one.
import { BASE, launch, requireLocalMode, shot } from "./lib.mjs";

requireLocalMode();

const { browser, page, errors } = await launch();
page.setDefaultTimeout(30000);
const fail = (m) => { throw new Error(m); };

await page.goto(`${BASE}/`, { waitUntil: "networkidle" });
await page.waitForTimeout(1200);
await shot(page, "prod-home");
const headers = (await page.request.get(`${BASE}/`)).headers();
if (headers["x-frame-options"] !== "DENY") fail("security headers missing");

await page.goto(`${BASE}/signup`, { waitUntil: "networkidle" });
await page.fill("#fullName", "Prod Check");
await page.fill("#email", `prod-${Date.now()}@example.com`);
await page.fill("#password", "password123");
if (await page.locator("#terms").count()) await page.check("#terms");
await page.getByRole("button", { name: "Create account" }).click();
await page.waitForURL("**/onboarding");
await page.getByRole("button", { name: "I already have a business running" }).click();
await page.fill("#name", "Prod Co");
await page.getByRole("button", { name: "SaaS / software" }).click();
await page.getByRole("button", { name: "Continue" }).click();
await page.getByRole("button", { name: "Continue" }).click();
await page.getByRole("button", { name: "Continue" }).click();
await page.getByRole("button", { name: "Create workspace" }).click();
await page.getByText("Here's what we understand").waitFor();
await page.getByRole("button", { name: "Go to dashboard" }).click();
await page.waitForURL("**/app");
await page.getByText("Suggested next step").waitFor();
await page.waitForTimeout(500);
await shot(page, "prod-overview");

// Development plan switching must be off in production.
await page.goto(`${BASE}/app/settings?tab=subscription`, { waitUntil: "networkidle" });
await page.getByText("Billing isn't configured").waitFor();
if (await page.getByRole("button", { name: "Switch to Pro" }).isEnabled()) fail("plan switch available in production");

console.log("prod smoke passed. browser errors:", errors.length ? errors : "none");
await browser.close();
