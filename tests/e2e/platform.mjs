// The connected platform: team roles, knowledge, execution, experiments, campaigns, analytics,
// automations, integrations and sharing. Needs a running server (npm run dev).
import { BASE, launch, requireLocalMode, shot } from "./lib.mjs";

requireLocalMode();

const { browser, page, errors } = await launch();
page.setDefaultTimeout(30000);
const stamp = Date.now();
const ownerEmail = `owner-${stamp}@example.com`;
const viewerEmail = `viewer-${stamp}@example.com`;
const results = [];

async function step(name, fn) {
  const started = Date.now();
  try {
    await fn();
    results.push(`ok   ${name} (${Date.now() - started}ms)`);
  } catch (error) {
    results.push(`FAIL ${name}: ${String(error.message).split("\n")[0]}`);
    await shot(page, `platform-fail-${name.replace(/\W+/g, "-")}`).catch(() => {});
  }
  console.log(results[results.length - 1]);
}
const go = (path, p = page) => p.goto(`${BASE}${path}`, { waitUntil: "load", timeout: 120000 }).then(() => p.waitForTimeout(600));
const button = (name, p = page) => p.getByRole("button", { name }).first();
const toast = (text, p = page) => p.getByText(text).first().waitFor({ timeout: 45000 });

async function chooseOption(label, option, p = page) {
  await p.getByRole("combobox", { name: label }).first().click();
  await p.getByRole("option", { name: option, exact: true }).click();
}

await step("owner signs up and onboards", async () => {
  await go("/signup");
  await page.fill("#fullName", "Olive Owner");
  await page.fill("#email", ownerEmail);
  await page.fill("#password", "password123");
  await page.check("#terms");
  await button("Create account").click();
  await page.waitForURL("**/onboarding", { timeout: 90000 });
  await button("I already have a business running").click();
  await page.fill("#name", "Fern House");
  await button("E-commerce store").click();
  await button("Continue").click();
  await page.fill("#desc", "Modular shelving for small apartments.");
  await page.fill("#products", "Shelf panels");
  await page.fill("#audience", "Renters");
  await button("Continue").click();
  await page.fill("#goal", "200 orders a month");
  await button("Continue").click();
  await button("Create workspace").click();
  await page.getByText("Here's what we understand").waitFor({ timeout: 90000 });
});

await step("switch to Pro in development mode", async () => {
  await go("/app/settings?tab=subscription");
  await button("Switch to Pro").click();
  await toast("Switched to Pro");
});

await step("every new page loads", async () => {
  for (const path of ["/app", "/app/knowledge", "/app/knowledge?tab=decisions", "/app/experiments", "/app/brand", "/app/campaigns", "/app/integrations", "/app/automations", "/app/activity", "/app/portfolio", "/app/analytics", "/app/tasks", "/app/settings?tab=workspace", "/app/settings?tab=usage"]) {
    const response = await page.goto(`${BASE}${path}`, { waitUntil: "load", timeout: 120000 });
    if (response.status() !== 200) throw new Error(`${path} returned ${response.status()}`);
  }
  await go("/app");
  await page.getByLabel("Command center").waitFor();
  await shot(page, "command-center");
});

await step("profile answers reach Business Knowledge with a source", async () => {
  await go("/app/knowledge");
  await page.getByText("Modular shelving for small apartments.").first().waitFor();
  await page.getByText("You told us").first().waitFor();
  await shot(page, "knowledge");
});

await step("a fact can be added, then marked out of date", async () => {
  await button("Add a fact").click();
  await page.fill("#fact-text", "Most customers find us through referrals.");
  await page.getByRole("dialog").getByRole("button", { name: "Save" }).click();
  await page.getByText("Most customers find us through referrals.").first().waitFor();
  const row = page.locator("li", { hasText: "Most customers find us through referrals." });
  await row.hover();
  await row.getByRole("button", { name: "Outdated" }).click();
  await toast("Marked as out of date");
  await page.getByText("Most customers find us through referrals.").first().waitFor({ state: "detached", timeout: 15000 });
});

await step("a decision is recorded and reaches knowledge", async () => {
  await go("/app/knowledge?tab=decisions");
  await button("Record a decision").click();
  await page.fill("#d-title", "Focus on Instagram first");
  await page.fill("#d-why", "That's where renters are.");
  await button("Save decision").click();
  await page.getByText("Focus on Instagram first").first().waitFor();
});

await step("completing a task keeps its details, and repeats create the next one", async () => {
  await go("/app/tasks");
  await button("New task").click();
  await page.fill("#task-title", "Weekly newsletter");
  await page.fill("#task-desc", "Keep this description");
  await chooseOption("Repeats", "Weekly");
  await button("Add task").click();
  await toast("Task added");
  await page.getByRole("button", { name: "Complete task" }).first().click();
  await page.waitForTimeout(2500);
  await go("/app/tasks");
  // The finished one and the new copy.
  if ((await page.getByText("Weekly newsletter").count()) !== 2) throw new Error("Next repeat wasn't created");
  await page.locator("section[aria-label='Done']").getByRole("button", { name: "Weekly newsletter" }).click();
  await page.getByText("Keep this description").or(page.locator("#task-desc")).first().waitFor();
  if ((await page.inputValue("#task-desc")) !== "Keep this description") throw new Error("Completing the task wiped its description");
  await page.keyboard.press("Escape");
});

await step("a task can't finish before what it waits on", async () => {
  await button("New task").click();
  await page.fill("#task-title", "Blocked work");
  await chooseOption("Add a task to wait on", "Weekly newsletter");
  await button("Add task").click();
  await toast("Task added");
  await page.locator("li", { hasText: "Blocked work" }).getByRole("button", { name: "Complete task" }).click();
  await toast("Finish \"Weekly newsletter\" first");
  await button("Timeline").click();
  await shot(page, "tasks-timeline");
});

await step("an experiment can't claim a win without numbers", async () => {
  await go("/app/experiments");
  await button("New experiment").first().click();
  await page.fill("#x-title", "Shorter checkout");
  await page.fill("#x-hyp", "If we remove a step, more people finish.");
  await page.getByRole("combobox", { name: "Outcome" }).click();
  if (await page.getByRole("option", { name: "Improved" }).count()) throw new Error("Improved was offered without measurements");
  await page.keyboard.press("Escape");
  await page.fill("#x-before", "2.1");
  await page.fill("#x-after", "2.6");
  await chooseOption("Outcome", "Improved");
  await page.getByRole("dialog").getByRole("button", { name: "Save" }).click();
  await toast("Saved");
  await page.getByText("Measured improvement").first().waitFor();
  await shot(page, "experiments");
});

await step("brand voice saves and campaigns draft linked assets", async () => {
  await go("/app/brand");
  await page.fill("#b-voice", "Warm and direct.");
  await page.getByRole("button", { name: "Save", exact: true }).first().click();
  await toast("Brand voice saved");
  await go("/app/campaigns");
  await button("New campaign").first().click();
  await page.fill("#nc-name", "Autumn launch");
  await page.fill("#nc-obj", "Sell starter kits");
  await button("Create campaign").click();
  await page.waitForURL("**/app/campaigns?campaign=*");
  await page.getByRole("button", { name: "Instagram" }).click();
  await button("Draft for 1 channel").click();
  await page.getByText("(template)").first().waitFor({ timeout: 60000 });
  await chooseOption(/Approval for/, "In review");
  await toast("Autumn launch").catch(() => {});
  await shot(page, "campaign");
});

await step("asset edits keep a version that can be restored", async () => {
  await page.getByRole("link", { name: /Open .*template/ }).first().click();
  await page.waitForURL("**/app/marketing?asset=*");
  await page.locator("article textarea").first().fill("My edited copy");
  await button(/^Save$/).click();
  await toast("Saved");
  await go(page.url().replace(BASE, ""));
  await button(/^v2$/).click();
  await page.getByText("Before your edit").waitFor();
  await page.keyboard.press("Escape");
});

await step("CSV import and a limit show source labels", async () => {
  await go("/app/analytics");
  await page.locator("input[type=file]").first().setInputFiles({ name: "m.csv", mimeType: "text/csv", buffer: Buffer.from("date,metric,value\n2026-09-30,Orders,100\n2026-10-31,Orders,80\nbad,Orders,1") });
  await page.getByText(/Imported 2 values/).first().waitFor();
  await go("/app/analytics");
  await page.getByText("CSV import").first().waitFor();
  await page.getByText(/attribution/i).first().waitFor();
  await button("Limits").click();
  await page.fill("#al-below", "90");
  await page.getByRole("dialog").getByRole("button", { name: "Save" }).click();
  await toast("Limits saved");
  await shot(page, "analytics");
});

await step("the overview shows real movement, not invented data", async () => {
  await go("/app");
  await page.getByText("Orders moved the wrong way").waitFor();
});

await step("an automation rule is saved and checks run", async () => {
  await go("/app/automations");
  await page.getByRole("button", { name: /Tell me about overdue tasks/ }).click();
  await page.getByRole("dialog").getByText("What this rule will do").waitFor();
  await button("Save rule").click();
  await toast("Rule saved");
  await button("Run checks now").click();
  await page.getByText(/Checked\./).first().waitFor();
  await shot(page, "automations");
});

await step("integrations separate connected from planned, honestly", async () => {
  await go("/app/integrations");
  await page.getByText("Nothing connected yet").waitFor();
  await page.getByText("Planned, not available yet").waitFor();
  await page.getByText("Not available yet.").first().waitFor();
  await page.getByText(/Not set up on this server yet/).first().waitFor();
  await shot(page, "integrations");
});

let inviteLink = "";
await step("owner invites a viewer", async () => {
  await go("/app/settings?tab=workspace");
  await page.getByLabel("Email address").fill(viewerEmail);
  await chooseOption("Role", "Viewer");
  await button("Invite").click();
  await page.getByText(/Share this link/).waitFor();
  inviteLink = await page.locator("code").first().innerText();
  await shot(page, "team");
});

let shareLink = "";
await step("a report can be shared read-only", async () => {
  await go("/app/marketing");
  await button("Share").click();
  shareLink = await page.getByLabel("Share link").inputValue();
  if (!shareLink.includes("/share/")) throw new Error("No link");
});

await step("the shared link works without an account, and only shows that report", async () => {
  const context = await page.context().browser().newContext();
  const visitor = await context.newPage();
  await visitor.goto(shareLink, { waitUntil: "load", timeout: 120000 });
  await visitor.getByText("Read-only report").waitFor();
  if (await visitor.getByRole("navigation", { name: "Application" }).count()) throw new Error("App navigation leaked");
  await visitor.goto(shareLink.replace(/.{4}$/, "xxxx"), { waitUntil: "load" });
  if (await visitor.getByText("Read-only report").count()) throw new Error("A wrong token worked");
  await context.close();
});

const context2 = await page.context().browser().newContext();
const viewer = await context2.newPage();
await step("the viewer signs up from the invitation and joins", async () => {
  await viewer.goto(inviteLink, { waitUntil: "load", timeout: 120000 });
  await viewer.getByText("Join Fern House").waitFor();
  await viewer.getByRole("link", { name: "Create an account" }).click();
  await viewer.fill("#fullName", "Vic Viewer");
  await viewer.fill("#email", viewerEmail);
  await viewer.fill("#password", "password123");
  await viewer.check("#terms");
  await viewer.waitForTimeout(800);
  await viewer.getByRole("button", { name: "Create account" }).click();
  await viewer.waitForURL("**/invite/**", { timeout: 90000 });
  await viewer.getByRole("button", { name: "Accept invitation" }).click();
  await viewer.waitForURL("**/app", { timeout: 90000 });
  await viewer.getByText("view-only access").first().waitFor();
});

await step("the viewer can read but not change anything", async () => {
  await viewer.goto(`${BASE}/app/tasks`, { waitUntil: "load", timeout: 120000 });
  await viewer.getByText("Blocked work").first().waitFor();
  await viewer.goto(`${BASE}/app/knowledge`, { waitUntil: "load", timeout: 120000 });
  await viewer.getByText("Modular shelving").first().waitFor();
  if (await viewer.getByRole("button", { name: "Add a fact" }).count()) throw new Error("Viewer was offered Add a fact");
});

await step("the invitation link works only once", async () => {
  await viewer.goto(inviteLink, { waitUntil: "load", timeout: 120000 });
  await viewer.getByText("This invitation isn't valid").waitFor();
});

await step("activity shows who did what", async () => {
  await go("/app/activity");
  await page.getByText("Vic Viewer").first().waitFor();
  await page.getByText(/completed "Weekly newsletter"/).first().waitFor();
  await shot(page, "activity");
});

await step("forgot password and SEO files exist", async () => {
  for (const path of ["/forgot-password", "/robots.txt", "/sitemap.xml"]) {
    const response = await page.request.get(`${BASE}${path}`);
    if (response.status() !== 200) throw new Error(`${path} returned ${response.status()}`);
  }
});

await step("new pages fit on a phone", async () => {
  await page.setViewportSize({ width: 390, height: 800 });
  for (const path of ["/app", "/app/knowledge", "/app/experiments", "/app/brand", "/app/campaigns", "/app/integrations", "/app/automations", "/app/activity", "/app/tasks", "/app/analytics", "/app/settings?tab=workspace"]) {
    await go(path);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    if (overflow > 1) throw new Error(`${path} overflows by ${overflow}px`);
  }
  await page.setViewportSize({ width: 1440, height: 900 });
});

await context2.close();
await browser.close();
console.log(`\nConsole errors: ${errors.length}`);
errors.slice(0, 10).forEach((e) => console.log(`  ${String(e).slice(0, 200)}`));
const failed = results.filter((r) => r.startsWith("FAIL"));
console.log(`\n${results.length - failed.length} of ${results.length} passed`);
process.exit(failed.length ? 1 : 0);
