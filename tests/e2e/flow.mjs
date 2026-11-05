// Full product walkthrough against a running server: npm run dev, then npm run test:e2e
// Signs up a new local account and exercises every module.
import { BASE, launch, requireLocalMode, shot } from "./lib.mjs";

requireLocalMode();

const { browser, page, errors } = await launch();
page.setDefaultTimeout(30000);
const email = `e2e-${Date.now()}@example.com`;
const results = [];

async function step(name, fn) {
  const started = Date.now();
  try {
    await fn();
    results.push(`ok   ${name} (${Date.now() - started}ms)`);
  } catch (error) {
    results.push(`FAIL ${name}: ${String(error.message).split("\n")[0]}`);
    await shot(page, `fail-${name.replace(/\W+/g, "-")}`).catch(() => {});
  }
  console.log(results[results.length - 1]);
}
const go = (path) => page.goto(`${BASE}${path}`, { waitUntil: "load", timeout: 90000 });
const settled = () => page.waitForTimeout(700);
const clickButton = (name) => page.getByRole("button", { name }).first().click();

await step("public pages load", async () => {
  for (const p of ["/", "/features", "/pricing"]) {
    const res = await go(p);
    if (res.status() !== 200) throw new Error(`${p} returned ${res.status()}`);
  }
});

await step("protected pages redirect to login", async () => {
  await go("/app");
  await page.waitForURL("**/login");
});

await step("signup creates an account", async () => {
  await go("/signup");
  await page.fill("#fullName", "Test Owner");
  await page.fill("#email", email);
  await page.fill("#password", "password123");
  if (await page.locator("#terms").count()) await page.check("#terms");
  await clickButton("Create account");
  await page.waitForURL("**/onboarding", { timeout: 60000 });
});

await step("onboarding creates a workspace and summary", async () => {
  await clickButton("I already have a business running");
  await page.fill("#name", "Fern House");
  await page.fill("#website", "example.com");
  await clickButton("E-commerce store");
  await shot(page, "onboarding-1");
  await clickButton("Continue");
  await page.fill("#desc", "Modular shelving for small apartments.");
  await page.fill("#products", "Shelf panels and starter kits");
  await page.fill("#audience", "Renters in small apartments");
  await clickButton("Continue");
  await page.fill("#goal", "Reach 200 orders a month");
  await clickButton("Visitors don't convert");
  await shot(page, "onboarding-3");
  await clickButton("Continue");
  await page.getByText("Average order value").waitFor();
  await page.fill("#aov", "$62");
  await clickButton("Create workspace");
  await page.getByText("Here's what we understand").waitFor({ timeout: 60000 });
  await shot(page, "onboarding-done");
});

await step("overview loads", async () => {
  await clickButton("Go to dashboard");
  await page.waitForURL("**/app");
  await page.getByText("Suggested next step").waitFor();
  await settled();
  await shot(page, "overview-empty");
});

await step("free plan locks gated modules", async () => {
  await go("/app/marketing");
  await page.getByText("Marketing Studio is on the Starter plan").waitFor();
  await shot(page, "locked");
});

await step("website audit reads a real page", async () => {
  await go("/app/intelligence");
  await shot(page, "intelligence-empty");
  await page.fill('input[aria-label="Website URL"]', "https://example.com");
  await clickButton("Analyze website");
  await page.getByText("Verified on your site").waitFor({ timeout: 60000 });
  await page.getByText("Development preview").first().waitFor();
  await settled();
  await shot(page, "audit", { fullPage: true });
});

await step("audit rejects internal addresses", async () => {
  await page.fill('input[aria-label="Website URL"]', "http://169.254.169.254/latest/meta-data");
  await clickButton("Analyze website");
  await page.getByText(/Private or internal/).waitFor();
});

await step("recommendation converts to a task", async () => {
  await go("/app/intelligence");
  const add = page.getByRole("button", { name: "Add to tasks" }).first();
  await add.waitFor();
  await page.waitForTimeout(2500); // allow hydration on a cold dev server
  await add.click();
  await page.getByText("In your tasks").first().waitFor();
  await go("/app/tasks");
  await page.getByRole("button", { name: /Fix: / }).first().waitFor();
});

await step("switch plan in development mode", async () => {
  await go("/app/settings?tab=subscription");
  await shot(page, "settings-subscription");
  await clickButton("Switch to Agency");
  await page.getByText("You're on Agency").waitFor();
});

await step("marketing studio generates, edits and saves", async () => {
  await go("/app/marketing");
  await page.fill("#objective", "Sell more starter kits");
  await clickButton("Generate");
  await page.locator('input[aria-label="Title"]').waitFor({ timeout: 60000 });
  await settled();
  await shot(page, "marketing");
  const editor = page.locator("article textarea").first();
  await editor.fill("Edited copy that should persist.");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await page.getByText("Saved", { exact: true }).waitFor();
  await page.reload();
  await page.locator("article textarea").first().waitFor();
  const value = await page.locator("article textarea").first().inputValue();
  if (value !== "Edited copy that should persist.") throw new Error(`edit not persisted: ${value}`);
});

await step("marketing campaign", async () => {
  await page.getByRole("button", { name: "New campaign" }).click();
  await page.fill("#campaign-name", "Spring launch");
  await clickButton("Create campaign");
  await page.getByRole("link", { name: "Spring launch" }).waitFor();
});

for (const [module, heading] of [["pricing", "Review my pricing"], ["retention", "Analyze onboarding"], ["conversion", "Analyze a page"]]) {
  await step(`${module} studio generates and saves`, async () => {
    await go(`/app/${module}`);
    await page.getByRole("radio", { name: new RegExp(heading) }).waitFor();
    await clickButton("Generate");
    await page.getByText("Copy all").waitFor({ timeout: 60000 });
    await settled();
    await shot(page, module);
  });
}

await step("strategist answers and persists a thread", async () => {
  await go("/app/strategist");
  await shot(page, "strategist-empty");
  await page.fill('textarea[aria-label="Ask the Strategist"]', "What should I fix first?");
  await page.getByRole("button", { name: "Send" }).click();
  await page.waitForURL(/thread=/, { timeout: 60000 });
  await page.getByText("wasn't analyzed").waitFor();
  await settled();
  await shot(page, "strategist");
});

await step("competitors: add, analyze and compare", async () => {
  await go("/app/competitors");
  await clickButton("Add competitor");
  await page.fill("#comp-name", "Example Rival");
  await page.fill("#comp-url", "example.org");
  await page.getByRole("dialog").getByRole("button", { name: "Add competitor" }).click();
  await clickButton("Analyze now");
  await page.getByText("Website structure").waitFor({ timeout: 60000 });
  await settled();
  await shot(page, "competitor");
  await clickButton("Check for changes");
  await page.getByText("No changes on their public pages").first().waitFor({ timeout: 60000 });
  await page.getByText("What changed").waitFor();
  await clickButton("Compare with my business");
  await page.waitForURL(/report=/, { timeout: 60000 });
  await page.getByRole("columnheader", { name: "Example Rival" }).waitFor();
  await settled();
  await shot(page, "competitor-report");
});

await step("analytics: real values, demo labels, goals", async () => {
  await go("/app/analytics");
  await shot(page, "analytics-empty");
  await clickButton("Revenue");
  await page.getByRole("heading", { name: "Revenue" }).waitFor();
  await clickButton("Add value");
  await page.fill("#rec-value", "1000");
  await page.fill("#rec-date", "2026-09-01");
  await clickButton("Save value");
  await page.getByText("Add one more value").waitFor();
  await clickButton("Add value");
  await page.fill("#rec-value", "1500");
  await page.fill("#rec-date", "2026-10-01");
  await clickButton("Save value");
  await page.getByText("+50.0%").first().waitFor();
  await clickButton("Add goal");
  await page.fill("#goal-title", "Reach $3,000 a month");
  await page.fill("#goal-target", "3000");
  await page.getByRole("dialog").getByLabel("Connected metric").click();
  await page.getByRole("option", { name: "Revenue" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Add goal" }).click();
  await page.getByText("target $3,000").waitFor();
  await settled();
  await page.waitForTimeout(800);
  await shot(page, "analytics", { fullPage: true });
});

await step("growth planner creates a project and tasks", async () => {
  await go("/app/planner");
  await page.getByRole("button", { name: "30 days" }).click();
  await page.fill("#plan-hours", "10");
  await clickButton("Generate plan");
  await page.getByText(/of \d+ tasks done/).waitFor({ timeout: 60000 });
  await settled();
  await shot(page, "planner", { fullPage: true });
});

await step("tasks: create, complete, filter, date view, delete", async () => {
  await go("/app/tasks");
  await clickButton("New task");
  await page.fill("#task-title", "Write launch email");
  await clickButton("Add task");
  await page.getByRole("button", { name: "Write launch email" }).waitFor();
  await settled();
  await shot(page, "tasks-board");
  const card = page.locator("li", { hasText: "Write launch email" }).first();
  await card.getByRole("button", { name: "Complete task" }).click();
  await page.getByRole("region", { name: "Done" }).getByText("Write launch email").waitFor();
  await page.reload();
  await page.getByRole("region", { name: "Done" }).getByText("Write launch email").waitFor();
  await clickButton("By date");
  await page.getByText(/Completed ·/).waitFor();
  await settled();
  await shot(page, "tasks-dates");
  await page.getByRole("button", { name: "Write launch email" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Delete" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Delete" }).click();
  await page.getByRole("button", { name: "Write launch email" }).waitFor({ state: "detached" });
});

await step("library lists saved work", async () => {
  await go("/app/library");
  await page.getByRole("button", { name: /Everything/ }).waitFor();
  await page.getByRole("button", { name: /Audits/ }).waitFor();
  await settled();
  await shot(page, "library");
});

await step("settings tabs all load", async () => {
  for (const tab of ["profile", "business", "workspace", "usage", "notifications", "integrations", "account"]) {
    const res = await go(`/app/settings?tab=${tab}`);
    if (res.status() !== 200) throw new Error(`${tab} returned ${res.status()}`);
    await settled();
    await shot(page, `settings-${tab}`);
  }
});

await step("document upload and validation", async () => {
  await go("/app/settings?tab=business");
  await page.setInputFiles('input[type="file"]', { name: "feedback.md", mimeType: "text/markdown", buffer: Buffer.from("Customers love the starter kit.") });
  await page.getByText("feedback.md").waitFor();
  await page.setInputFiles('input[type="file"]', { name: "evil.html", mimeType: "text/html", buffer: Buffer.from("<script>alert(1)</script>") });
  await page.getByText(/Upload a PDF/).waitFor();
});

await step("overview reflects the whole loop", async () => {
  await go("/app");
  await settled();
  await page.waitForTimeout(600);
  await shot(page, "overview-full", { fullPage: true });
});

await step("mobile layout", async () => {
  await page.setViewportSize({ width: 390, height: 844 });
  await go("/app");
  await settled();
  await page.getByRole("button", { name: "Open menu" }).click();
  await page.getByRole("dialog", { name: "Navigation" }).getByRole("link", { name: "Projects & Tasks" }).click();
  await page.waitForURL("**/app/tasks");
  await settled();
  await shot(page, "mobile-tasks");
  await go("/");
  await settled();
  await shot(page, "mobile-home");
  await page.setViewportSize({ width: 1440, height: 900 });
});

await step("beginner path: from homepage to launch path", async () => {
  await browser.contexts()[0].clearCookies();
  await page.setViewportSize({ width: 1440, height: 900 });
  await go("/signup?path=beginner");
  await page.getByText("No marketing experience needed").waitFor();
  await page.fill("#fullName", "New Founder");
  await page.fill("#email", `beginner-${email}`);
  await page.fill("#password", "password123");
  if (await page.locator("#terms").count()) await page.check("#terms");
  await clickButton("Create account");
  await page.waitForURL("**/onboarding?path=beginner", { timeout: 60000 });
  await page.getByText("First, what are you launching?").waitFor();
  await page.fill("#name", "Tiny App");
  await clickButton("SaaS / software");
  await clickButton("Continue");
  await page.getByText("Tell us about it, in your own words").waitFor();
  await page.fill("#audience", "Busy parents");
  await clickButton("Show me where to start");
  await page.getByText("Here's what we understand").waitFor({ timeout: 60000 });
  await page.getByText("Build your Launch Path").waitFor();
  await shot(page, "beginner-welcome");
  await clickButton("Show me where to start");
  await page.waitForURL("**/app/launch");
  await page.getByText("Feeling lost? That's what this is for.").waitFor();
  await settled();
  await shot(page, "launch-setup");
  await page.waitForTimeout(1500);
  await clickButton("It's ready, but nobody knows about it");
  await clickButton("Show me where to start");
  await page.getByText("Don't worry about these yet").waitFor({ timeout: 60000 });
  await settled();
  await shot(page, "launch-path", { fullPage: true });
  await page.getByRole("button", { name: "I did this" }).first().click();
  await page.getByText("step 2 of", { exact: false }).count();
  await page.waitForTimeout(800);
  await go("/app");
  await page.getByText("Your Launch Path: step 2 of").waitFor();
  await page.getByText("What should I post?").waitFor();
  if (await page.getByText("Add metrics").count()) throw new Error("beginner overview still shows the empty metrics panel");
  await settled();
  await shot(page, "beginner-overview");
  await go("/app/tasks");
  await page.getByRole("button", { name: /Talk to 5 people/ }).waitFor();
});

await step("free plan can use the Content Planner", async () => {
  await go("/app/content");
  await settled();
  await shot(page, "content-empty");
  await page.waitForTimeout(1500);
  await page.getByRole("button", { name: "TikTok", exact: true }).click();
  await clickButton("No face on camera");
  await clickButton("Tell me what to post");
  await page.getByText("Your posts").waitFor({ timeout: 60000 });
  await settled();
  await shot(page, "content-plan", { fullPage: true });
  await page.getByRole("tab", { name: "Visuals & POV" }).first().click();
  await page.getByText("What to shoot or design").first().waitFor();
  await settled();
  await shot(page, "content-visuals");
  await page.getByRole("tab", { name: "Writing" }).first().click();
  await page.getByText("Caption, ready to paste").first().waitFor();
  await page.getByRole("button", { name: "Add all to tasks" }).click();
  await page.getByRole("button", { name: "All in your tasks" }).waitFor();
  await go("/app/tasks");
  await page.getByRole("button", { name: /Instagram carousel/ }).first().waitFor();
  await page.reload();
  await page.getByRole("button", { name: /Instagram carousel/ }).first().waitFor();
});

await step("no data leaks between accounts", async () => {
  await browser.contexts()[0].clearCookies();
  await go("/signup");
  await page.fill("#fullName", "Second User");
  await page.fill("#email", `second-${email}`);
  await page.fill("#password", "password123");
  if (await page.locator("#terms").count()) await page.check("#terms");
  await clickButton("Create account");
  await page.waitForURL("**/onboarding", { timeout: 60000 });
  const response = await page.request.post(`${BASE}/api/ai/run`, { data: { workflow: "business_summary", input: {} } });
  if (response.status() !== 400) throw new Error(`expected 400 with no workspace, got ${response.status()}`);
});

await step("signed-out API access is refused", async () => {
  await browser.contexts()[0].clearCookies();
  const response = await page.request.post(`${BASE}/api/ai/run`, { data: { workflow: "website_audit", input: { url: "https://example.com" } } });
  if (response.status() !== 401) throw new Error(`expected 401, got ${response.status()}`);
});

const unique = [...new Set(errors)];
console.log(`\n${results.filter((r) => r.startsWith("ok")).length}/${results.length} steps passed`);
console.log("browser errors:", unique.length ? unique : "none");
await browser.close();
process.exit(results.some((r) => r.startsWith("FAIL")) ? 1 : 0);
