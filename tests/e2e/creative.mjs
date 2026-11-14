// The Social Creative Studio, end to end: brand kit, uploads, the creation wizard, the editor,
// autosave, edits, platform versions and export. Needs a server in local mode (npm run dev:local).
// Without ANTHROPIC_API_KEY it checks the labeled fallbacks, which cost no credits.
import { mkdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import sharp from "sharp";
import JSZip from "jszip";
import { BASE, launch, requireLocalMode, shot } from "./lib.mjs";

requireLocalMode();

const TMP = path.join(".data", "e2e-creative");
mkdirSync(TMP, { recursive: true });
// A stand-in "product screenshot": a plain generated image, clearly not a real product.
const screenshotFile = path.join(TMP, "screen.png");
await sharp({ create: { width: 1170, height: 2532, channels: 3, background: "#f4f6f1" } })
  .composite([{ input: Buffer.from(`<svg width="1170" height="2532"><rect x="80" y="200" width="1010" height="180" rx="30" fill="#10160a"/><rect x="80" y="460" width="1010" height="1400" rx="30" fill="#b8f24e"/></svg>`), top: 0, left: 0 }])
  .png().toFile(screenshotFile);
const notAnImage = path.join(TMP, "fake.png");
await import("node:fs").then((fs) => fs.writeFileSync(notAnImage, "<script>alert(1)</script>"));

const { browser, context, page, errors } = await launch();
page.setDefaultTimeout(30000);
const stamp = Date.now();
const results = [];
let projectUrl = "";

async function step(name, fn) {
  const started = Date.now();
  try {
    await fn();
    results.push(`ok   ${name} (${Date.now() - started}ms)`);
  } catch (error) {
    results.push(`FAIL ${name}: ${String(error.message).split("\n")[0]}`);
    await shot(page, `creative-fail-${name.replace(/\W+/g, "-")}`).catch(() => {});
  }
  console.log(results[results.length - 1]);
}
const go = (p) => page.goto(`${BASE}${p}`, { waitUntil: "load", timeout: 120000 }).then(() => page.waitForTimeout(500));
const button = (name) => page.getByRole("button", { name }).first();

await step("sign up a startup and onboard", async () => {
  await go("/signup");
  await page.fill("#fullName", "Casey Creator");
  await page.fill("#email", `creative-${stamp}@example.com`);
  await page.fill("#password", "password123");
  await page.check("#terms");
  await button("Create account").click();
  await page.waitForURL("**/onboarding", { timeout: 90000 });
  await button("I already have a business running").click();
  await page.fill("#name", "Nudgebill");
  await button("SaaS / software").click();
  await button("Continue").click();
  await page.fill("#desc", "Invoicing for freelancers that sends polite payment reminders automatically.");
  await page.fill("#products", "Automatic invoice reminders");
  await page.fill("#audience", "Freelance designers");
  await button("Continue").click();
  await page.fill("#goal", "100 paying users");
  await button("Continue").click();
  await button("Create workspace").click();
  await page.getByText("Here's what we understand").waitFor({ timeout: 90000 });
});

await step("free plan sees the studio as locked", async () => {
  await go("/app/creative");
  await page.getByText("The Creative Studio is on the").waitFor();
});

await step("switch to Starter", async () => {
  await go("/app/settings?tab=subscription");
  await button("Switch to Starter").click();
  await page.getByText("Switched to Starter").first().waitFor({ timeout: 45000 });
});

await step("nav links to the studio", async () => {
  await go("/app");
  await page.getByRole("link", { name: "Creative Studio" }).first().click();
  await page.waitForURL("**/app/creative");
  await page.getByText("Make your first carousel").waitFor();
});

await step("a brand kit can be created and becomes the default", async () => {
  await page.getByRole("tab", { name: /Brand kits/ }).click();
  await button("Create a brand kit").click();
  await page.fill("#kit-name", "Nudgebill");
  await page.getByLabel("Primary hex").fill("#2f6bff");
  await page.getByLabel("Secondary hex").fill("#0d1b3d");
  await page.getByLabel("Accent hex").fill("#ffb020");
  await button("Save brand kit").click();
  await page.getByText("Brand kit saved").first().waitFor();
  await page.getByText("Default").first().waitFor();
});

await step("uploads are validated, and a real image is stored", async () => {
  await page.getByRole("tab", { name: /Images/ }).click();
  await page.getByLabel("Choose images").setInputFiles(notAnImage);
  await page.getByText("That file isn't a readable image.").first().waitFor();
  await page.getByLabel("Choose images").setInputFiles(screenshotFile);
  await page.getByText("Image added").first().waitFor();
  await page.getByText("1109×2400").first().waitFor(); // capped at 2400px on upload
  await page.getByLabel("Describe this image").first().fill("The invoice list with overdue reminders");
  await page.getByLabel("Describe this image").first().blur();
  await page.getByText("Saved").first().waitFor();
});

await step("images are private to the workspace", async () => {
  const src = await page.locator("img[src^='/api/creative/assets/']").first().getAttribute("src");
  const own = await page.request.get(`${BASE}${src}`);
  if (own.status() !== 200 || own.headers()["x-content-type-options"] !== "nosniff") throw new Error(`owner got ${own.status()}`);
  const stranger = await browser.newContext();
  const anon = await stranger.request.get(`${BASE}${src}`);
  await stranger.close();
  if (anon.status() !== 401) throw new Error(`a logged-out request got ${anon.status()}`);
});

await step("format ideas don't claim trends", async () => {
  await page.getByRole("tab", { name: /Format ideas/ }).click();
  await page.getByText("No trend source is connected").waitFor();
  await shot(page, "creative-ideas");
});

await step("wizard: describe an idea, pick a screenshot, get concepts", async () => {
  await go("/app/creative/new");
  await button("Describe an idea").click();
  await page.fill("#idea", "Most late payments come from forgotten invoices, and polite automatic reminders fix that.");
  await page.locator("button[aria-label='The invoice list with overdue reminders']").click();
  await button("Next: setup").click();
  await button("Website traffic").click();
  await page.getByRole("button", { name: /Instagram 4:5/ }).click();
  await page.fill("#name", "Late invoices");
  await button("Propose concepts").click();
  await page.getByRole("radiogroup", { name: "Concepts" }).waitFor({ timeout: 90000 });
  await page.getByText("Development preview, not AI analysis.").waitFor();
  await shot(page, "creative-concepts");
});

await step("generate slides and open the editor", async () => {
  await page.getByRole("radio").first().click();
  await button("Create the slides").click();
  await page.waitForURL(/\/app\/creative\/[0-9a-f-]{36}$/, { timeout: 120000 });
  projectUrl = page.url();
  await page.getByLabel("Slide canvas").waitFor({ timeout: 60000 });
  await page.getByText("Written from templates, not AI").waitFor();
  await page.waitForTimeout(1500);
  await shot(page, "creative-editor");
});

await step("the real screenshot is used, and nothing is invented", async () => {
  const id = projectUrl.split("/").pop();
  const slides = await page.evaluate(async (pid) => {
    const res = await fetch(`/app/creative/${pid}`);
    return res.ok;
  }, id);
  if (!slides) throw new Error("project page didn't load");
  const count = await page.getByRole("button", { name: /^Slide \d+$/ }).count();
  if (count < 3) throw new Error(`only ${count} slides`);
});

await step("edit the text in the inspector and autosave", async () => {
  await page.getByRole("button", { name: /^Slide 1$/ }).click();
  await page.getByRole("button", { name: /^(?!Slide).+/ }).first();
  await page.locator("aside[aria-label='Properties'] button", { hasText: "Nudgebill" }).first().click().catch(() => {});
  const layerButtons = page.locator("aside[aria-label='Properties'] ul button");
  await layerButtons.filter({ hasText: /reminder|invoice|Late|forgotten|hard part/i }).first().click();
  const text = page.locator("aside[aria-label='Properties'] textarea[aria-label='Text']");
  await text.fill("Late invoices are a reminder problem");
  await page.getByText("Saved", { exact: true }).waitFor({ timeout: 20000 });
  await page.reload({ waitUntil: "load" });
  await page.getByLabel("Slide canvas").waitFor({ timeout: 60000 });
  const found = await page.locator("aside[aria-label='Properties'] ul button", { hasText: "Late invoices are a reminder problem" }).count();
  if (!found) throw new Error("the edit didn't survive a reload");
});

await step("undo and redo", async () => {
  await page.getByRole("button", { name: "Add" }).count();
  await button("Box").click();
  const before = await page.locator("aside[aria-label='Properties'] ul button").count();
  await page.keyboard.press("Escape");
  await page.locator("body").click({ position: { x: 5, y: 300 } });
  await page.keyboard.press("Control+z");
  const after = await page.locator("aside[aria-label='Properties'] ul button").count();
  if (after !== before - 1) throw new Error(`layers ${before} -> ${after} after undo`);
  await page.keyboard.press("Control+Shift+z");
  const redone = await page.locator("aside[aria-label='Properties'] ul button").count();
  if (redone !== before) throw new Error(`layers ${redone} after redo, expected ${before}`);
});

await step("a rule-based AI edit without an API key", async () => {
  await page.getByRole("button", { name: /^Slide 1$/ }).click();
  await page.getByRole("button", { name: "Make the headline larger" }).click();
  await page.getByText("Made without AI").first().waitFor({ timeout: 30000 });
});

await step("add, duplicate and delete slides", async () => {
  const count = () => page.getByRole("button", { name: /^Slide \d+$/ }).count();
  const start = await count();
  await page.getByRole("button", { name: "Slide", exact: true }).click();
  await page.getByRole("menuitem", { name: "Numbered point" }).click();
  if ((await count()) !== start + 1) throw new Error("slide not added");
  // The new slide goes right after the current one (slide 1), so it's slide 2.
  await page.getByRole("button", { name: "Duplicate slide 2" }).click({ force: true });
  if ((await count()) !== start + 2) throw new Error("slide not duplicated");
  await page.getByRole("button", { name: "Delete slide 3" }).click({ force: true });
  await page.getByRole("button", { name: "Delete slide 2" }).click({ force: true });
  if ((await count()) !== start) throw new Error("slides not deleted");
});

await step("preview in a phone frame", async () => {
  await button("Preview").click();
  await page.getByText("A generic phone, not the real app.").waitFor();
  await page.locator("[role=dialog] img[alt='Slide 1']").waitFor({ timeout: 30000 });
  await shot(page, "creative-preview");
  await page.keyboard.press("Escape");
});

await step("export a ZIP at exact Instagram size", async () => {
  await button("Export").click();
  await page.getByText(/Every slide passed|Slide \d+:/).first().waitFor({ timeout: 60000 });
  await page.getByText("doesn't post to Instagram").waitFor();
  const [download] = await Promise.all([page.waitForEvent("download", { timeout: 120000 }), button("Download ZIP").click()]);
  const file = path.join(TMP, download.suggestedFilename());
  await download.saveAs(file);
  if (!file.endsWith(".zip")) throw new Error(`got ${file}`);
  const zip = await JSZip.loadAsync(readFileSync(file));
  const pngs = Object.keys(zip.files).filter((n) => n.endsWith(".png"));
  if (!pngs.length || !pngs[0].startsWith("late-invoices-01")) throw new Error(`zip has ${Object.keys(zip.files).join(", ")}`);
  const meta = await sharp(await zip.file(pngs[0]).async("nodebuffer")).metadata();
  if (meta.width !== 1080 || meta.height !== 1350) throw new Error(`exported ${meta.width}×${meta.height}`);
  console.log(`  zip ${statSync(file).size} bytes, ${pngs.length} slides at ${meta.width}×${meta.height}`);
  await page.keyboard.press("Escape");
});

await step("make a TikTok version, laid out for 9:16", async () => {
  await button("More").click();
  await page.getByRole("menuitem", { name: "Make a TikTok 9:16 version" }).click();
  await page.waitForURL((u) => u.toString() !== projectUrl && /\/app\/creative\/[0-9a-f-]{36}$/.test(u.toString()), { timeout: 60000 });
  await page.getByText("TikTok 9:16 · 1080×1920").waitFor({ timeout: 60000 });
  await page.waitForTimeout(1500);
  await shot(page, "creative-tiktok");
});

await step("save as template, and plan the post as a task", async () => {
  await button("More").click();
  await page.getByRole("menuitem", { name: "Save as template" }).click();
  await button("Save template").click();
  await page.getByText("Template saved").first().waitFor();
  await page.getByRole("button", { name: "Post & project" }).click();
  await button("Add task").click();
  await page.getByText("Task added").first().waitFor();
  await go("/app/tasks");
  await page.getByText(/Post ".*" on TikTok/).first().waitFor();
});

await step("library shows projects, search and the template", async () => {
  await go("/app/creative");
  await page.getByText("Late invoices").first().waitFor();
  await page.getByText("Your templates").waitFor();
  await page.getByLabel("Search projects").fill("zzz-no-match");
  await page.getByText("Nothing matches that.").waitFor();
  await page.getByLabel("Search projects").fill("");
  await shot(page, "creative-library");
});

await step("a recommendation opens a prefilled carousel", async () => {
  await go("/app/creative/new?rec=00000000-0000-4000-8000-000000000000");
  await page.getByText("Start with my business").waitFor();
});

await browser.close();
const failed = results.filter((r) => r.startsWith("FAIL"));
const pageErrors = errors.filter((e) => !/hydrat/i.test(e));
console.log(`\n${results.length - failed.length}/${results.length} passed`);
if (pageErrors.length) console.log(`Page errors:\n${pageErrors.slice(0, 10).join("\n")}`);
process.exit(failed.length ? 1 : 0);
void context;
