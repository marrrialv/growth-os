// Tests the app against the real Supabase project in .env.local, using throwaway accounts that are
// always deleted afterward. Needs a running server (npm run dev) connected to that project.
// Accounts are created already confirmed, so no emails go to the fake addresses.
import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { BASE, launch, shot } from "./lib.mjs";

const env = Object.fromEntries(
  readFileSync(".env.local", "utf8").split(/\r?\n/).map((line) => line.match(/^([A-Z0-9_]+)=(.*)$/)).filter(Boolean).map((m) => [m[1], m[2].trim()]),
);
const URL_ = env.NEXT_PUBLIC_SUPABASE_URL;
const PUBLISHABLE = env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
const admin = createClient(URL_, env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });

const stamp = Date.now();
const password = randomBytes(18).toString("base64url");
const addresses = { alice: `gos-test-alice-${stamp}@example.com`, bob: `gos-test-bob-${stamp}@example.com`, vic: `gos-test-vic-${stamp}@example.com` };
const ids = {};
const results = [];
const { browser, page, errors } = await launch();
page.setDefaultTimeout(45000);

async function step(name, fn, p = page) {
  try {
    await fn();
    results.push(`ok   ${name}`);
  } catch (error) {
    results.push(`FAIL ${name}: ${String(error.message).split("\n")[0].slice(0, 220)}`);
    await shot(p, `live-fail-${name.replace(/\W+/g, "-").slice(0, 50)}`).catch(() => {});
  }
  console.log(results[results.length - 1]);
}
const go = (path, p = page) => p.goto(`${BASE}${path}`, { waitUntil: "load", timeout: 120000 }).then(() => p.waitForTimeout(800));
const button = (name, p = page) => p.getByRole("button", { name }).first();

async function logIn(p, email, path = "/login") {
  await go(path, p);
  await p.fill("#email", email);
  await p.fill("#password", password);
  await button("Log in", p).click();
}

async function onboard(p, name) {
  await p.waitForURL("**/onboarding*", { timeout: 90000 });
  await button("I already have a business running", p).click();
  await p.fill("#name", name);
  await button("E-commerce store", p).click();
  await button("Continue", p).click();
  await p.fill("#desc", `${name} sells shelves.`);
  await p.fill("#products", "Shelf panels");
  await p.fill("#audience", "Renters");
  await button("Continue", p).click();
  await p.fill("#goal", "More orders");
  await button("Continue", p).click();
  await button("Create workspace", p).click();
  await p.getByText("Here's what we understand").waitFor({ timeout: 90000 });
}

/** A database client holding one user's real login, as a browser would, to try direct attacks. */
async function clientFor(email) {
  const client = createClient(URL_, PUBLISHABLE, { auth: { persistSession: false, autoRefreshToken: false } });
  const { error } = await client.auth.signInWithPassword({ email, password });
  if (error) throw new Error(`Login failed: ${error.message}`);
  return client;
}

let wsA;
let wsB;
let taskA;

try {
  await step("test accounts are created", async () => {
    for (const [key, email] of Object.entries(addresses)) {
      const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { full_name: `Test ${key}` } });
      if (error) throw new Error(error.message);
      ids[key] = data.user.id;
    }
    const { data } = await admin.from("profiles").select("id").in("id", Object.values(ids));
    if (data?.length !== 3) throw new Error(`Signup trigger made ${data?.length} profiles, expected 3`);
  });

  await step("a wrong password is refused", async () => {
    await go("/login");
    await page.fill("#email", addresses.alice);
    await page.fill("#password", "definitely-wrong-password");
    await button("Log in").click();
    await page.getByText("Incorrect email or password").waitFor();
  });

  await step("protected pages need a login", async () => {
    await go("/app");
    await page.waitForURL("**/login");
  });

  await step("login and onboarding create a real workspace", async () => {
    await logIn(page, addresses.alice);
    await onboard(page, "Alice Shelves");
    const { data } = await admin.from("workspace_members").select("workspace_id, role").eq("user_id", ids.alice);
    if (data?.[0]?.role !== "owner") throw new Error("Alice isn't the owner");
    wsA = data[0].workspace_id;
    await admin.from("subscriptions").update({ plan: "pro" }).eq("workspace_id", wsA);
  });

  await step("every main page loads on the real database", async () => {
    for (const path of ["/app", "/app/launch", "/app/library", "/app/activity", "/app/knowledge", "/app/knowledge?tab=decisions", "/app/intelligence", "/app/competitors", "/app/analytics", "/app/content", "/app/campaigns", "/app/marketing", "/app/brand", "/app/conversion", "/app/pricing", "/app/retention", "/app/strategist", "/app/planner", "/app/tasks", "/app/experiments", "/app/automations", "/app/integrations", "/app/portfolio", "/app/settings?tab=workspace", "/app/settings?tab=usage", "/app/settings?tab=subscription"]) {
      const response = await page.goto(`${BASE}${path}`, { waitUntil: "load", timeout: 120000 });
      if (response.status() !== 200) throw new Error(`${path} returned ${response.status()}`);
      if (await page.getByText("This page didn't load").count()) throw new Error(`${path} showed the error page`);
    }
    await shot(page, "live-overview");
  });

  await step("profile answers reach Business Knowledge", async () => {
    await go("/app/knowledge");
    await page.getByText("Alice Shelves sells shelves.").first().waitFor();
  });

  await step("tasks work, and completing one keeps its details", async () => {
    await go("/app/tasks");
    await button("New task").click();
    await page.fill("#task-title", "Live test task");
    await page.fill("#task-desc", "Keep this description");
    await button("Add task").click();
    await page.getByText("Task added").first().waitFor();
    await page.getByRole("button", { name: "Complete task" }).first().click();
    await page.waitForTimeout(2500);
    const { data } = await admin.from("tasks").select("id, status, description").eq("workspace_id", wsA).eq("title", "Live test task").single();
    if (data.status !== "done" || data.description !== "Keep this description") throw new Error(JSON.stringify(data));
    taskA = data.id;
  });

  await step("a saved decision, experiment and automation persist", async () => {
    await go("/app/knowledge?tab=decisions");
    await button("Record a decision").click();
    await page.fill("#d-title", "Focus on one channel");
    await button("Save decision").click();
    await page.getByText("Focus on one channel").first().waitFor();
    await go("/app/experiments");
    await button("New experiment").first().click();
    await page.fill("#x-title", "Shorter checkout");
    await page.getByRole("dialog").getByRole("button", { name: "Save" }).click();
    await page.getByText("Shorter checkout").first().waitFor();
    await go("/app/automations");
    await page.getByRole("button", { name: /Tell me about overdue tasks/ }).click();
    await button("Save rule").click();
    await page.getByText("Rule saved").first().waitFor();
    await button("Run checks now").click();
    await page.getByText(/Checked\./).first().waitFor();
  });

  await step("CSV import writes to the real database with its source", async () => {
    await go("/app/analytics");
    await page.locator("input[type=file]").first().setInputFiles({ name: "m.csv", mimeType: "text/csv", buffer: Buffer.from("date,metric,value\n2026-09-30,Orders,100\n2026-10-31,Orders,80") });
    await page.getByText(/Imported 2 values/).first().waitFor();
    const { data } = await admin.from("metric_snapshots").select("value, source").eq("workspace_id", wsA);
    if (data?.length !== 2 || data[0].source !== "csv") throw new Error(JSON.stringify(data));
  });

  await step("an audit reads a public page and saves", async () => {
    await go("/app/intelligence");
    await page.fill('input[aria-label="Website URL"]', "https://example.com");
    await button("Analyze website").click();
    await page.getByText("Verified on your site").waitFor({ timeout: 90000 });
    const { data } = await admin.from("audits").select("id").eq("workspace_id", wsA);
    if (!data?.length) throw new Error("No audit saved");
  });

  await step("competitor readings save, and history is readable", async () => {
    await go("/app/competitors");
    await button("Add competitor").click();
    await page.fill("#comp-name", "Example Rival");
    await page.fill("#comp-url", "example.org");
    await page.getByRole("dialog").getByRole("button", { name: "Add competitor" }).click();
    await button("Analyze now").click();
    await page.getByText("Website structure").waitFor({ timeout: 90000 });
    await page.waitForTimeout(800);
    await button("Check for changes").click();
    await page.getByText("No changes on their public pages").first().waitFor({ timeout: 60000 });
    await page.getByText("What changed").waitFor();
    await go("/app/competitors");
    await page.getByText("No changes seen on their public pages yet.").waitFor();
  });

  await step("a document uploads to private storage and downloads", async () => {
    await go("/app/settings?tab=business");
    await page.locator("input[type=file]").first().setInputFiles({ name: "notes.txt", mimeType: "text/plain", buffer: Buffer.from("Customers love the starter kit.") });
    await page.getByText("File uploaded").first().waitFor({ timeout: 60000 });
    const { data } = await admin.from("uploaded_files").select("id, storage_path").eq("workspace_id", wsA).single();
    const response = await page.request.get(`${BASE}/api/files/${data.id}`);
    if (response.status() !== 200 || !(await response.text()).includes("starter kit")) throw new Error(`Download returned ${response.status()}`);
    const direct = await page.request.get(`${URL_}/storage/v1/object/public/workspace-files/${data.storage_path}`);
    if (direct.status() === 200) throw new Error("The file is publicly readable");
  });

  const bobContext = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const bobPage = await bobContext.newPage();
  await step("a second account gets its own workspace", async () => {
    await logIn(bobPage, addresses.bob);
    await onboard(bobPage, "Bob Bakery");
    const { data } = await admin.from("workspace_members").select("workspace_id").eq("user_id", ids.bob);
    wsB = data[0].workspace_id;
    await go("/app/tasks", bobPage);
    if (await bobPage.getByText("Live test task").count()) throw new Error("Bob can see Alice's task");
    await go("/app/knowledge", bobPage);
    if (await bobPage.getByText("Alice Shelves").count()) throw new Error("Bob can see Alice's knowledge");
  }, bobPage);

  await step("the workspace cookie can't open someone else's workspace", async () => {
    await bobContext.addCookies([{ name: "gos_ws", value: wsA, url: BASE }]);
    await go("/app", bobPage);
    if (await bobPage.getByText("Alice Shelves").count()) throw new Error("A forged cookie opened Alice's workspace");
    await bobPage.getByText("Bob Bakery").first().waitFor();
    await bobContext.clearCookies({ name: "gos_ws" });
  }, bobPage);

  await step("direct database attacks with a real login all fail", async () => {
    const bob = await clientFor(addresses.bob);
    const empty = async (table, column = "workspace_id") => {
      const { data, error } = await bob.from(table).select("*").eq(column, wsA);
      if (error && error.code !== "42501") throw new Error(`${table}: ${error.message}`);
      if (data?.length) throw new Error(`Bob read ${data.length} rows from ${table}`);
    };
    for (const table of ["tasks", "knowledge_items", "decisions", "experiments", "metrics", "metric_snapshots", "automation_rules", "automation_runs", "competitor_profiles", "competitor_snapshots", "audits", "uploaded_files", "activity_log", "business_profiles", "subscriptions", "workspace_invites", "integrations"]) await empty(table);
    await empty("workspaces", "id");

    const refused = async (label, run) => {
      const { error, data } = await run();
      if (!error && !(Array.isArray(data) && data.length === 0)) throw new Error(`${label} wasn't refused`);
    };
    await refused("inserting into her workspace", () => bob.from("tasks").insert({ workspace_id: wsA, title: "Sneaky" }).select());
    await refused("changing her task", () => bob.from("tasks").update({ title: "Hacked" }).eq("id", taskA).select());
    await refused("deleting her task", () => bob.from("tasks").delete().eq("id", taskA).select());
    await refused("joining her workspace", () => bob.from("workspace_members").insert({ workspace_id: wsA, user_id: ids.bob, role: "owner" }).select());
    await refused("upgrading his own plan", () => bob.from("subscriptions").update({ plan: "agency" }).eq("workspace_id", wsB).select());
    await refused("promoting himself", () => bob.from("workspace_members").update({ role: "owner" }).eq("workspace_id", wsA).select());
    await refused("linking his task to her project", async () => {
      const { data: project } = await admin.from("projects").insert({ workspace_id: wsA, name: "Hers" }).select().single();
      return bob.from("tasks").insert({ workspace_id: wsB, title: "Link", project_id: project.id }).select();
    });
    await refused("creating a workspace directly", () => bob.rpc("create_workspace", { p_name: "x", p_owner: ids.alice }));
    await refused("refilling credits directly", () => bob.rpc("reserve_credits", { p_workspace: wsB, p_user: ids.bob, p_workflow: "x", p_credits: -999, p_allowance: 999, p_period: "2026-11-01" }));
    await refused("reading stored credentials", () => bob.from("integration_secrets").select("*"));
    const after = await admin.from("tasks").select("title").eq("id", taskA).single();
    if (after.data.title !== "Live test task") throw new Error("Alice's task was changed");
  });

  await step("a member's stored files are out of reach for others", async () => {
    const bob = await clientFor(addresses.bob);
    const { data: file } = await admin.from("uploaded_files").select("storage_path").eq("workspace_id", wsA).single();
    const { data } = await bob.storage.from("workspace-files").download(file.storage_path);
    if (data) throw new Error("Bob downloaded Alice's file");
    const { error } = await bob.storage.from("workspace-files").upload(`${wsA}/sneaky.txt`, new Blob(["x"]));
    if (!error) throw new Error("Bob uploaded into Alice's folder");
  });

  const vicContext = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const vicPage = await vicContext.newPage();
  let invite = "";
  await step("an invitation creates a working viewer", async () => {
    await go("/app/settings?tab=workspace");
    await page.getByLabel("Email address").fill(addresses.vic);
    await page.getByRole("combobox", { name: "Role" }).first().click();
    await page.getByRole("option", { name: "Viewer", exact: true }).click();
    await button("Invite").click();
    await page.getByText(/Share this link/).waitFor();
    invite = await page.locator("code").first().innerText();
    await logIn(vicPage, addresses.vic, `/login?next=${encodeURIComponent(new URL(invite).pathname)}`);
    await vicPage.waitForURL("**/invite/**", { timeout: 60000 });
    await button("Accept invitation", vicPage).click();
    await vicPage.waitForURL("**/app", { timeout: 60000 });
    await vicPage.getByText("view-only access").first().waitFor();
  }, vicPage);

  await step("the viewer can read but can't write, even directly", async () => {
    const vic = await clientFor(addresses.vic);
    const { data } = await vic.from("tasks").select("id").eq("workspace_id", wsA);
    if (!data?.length) throw new Error("Viewer can't read tasks");
    const write = await vic.from("tasks").insert({ workspace_id: wsA, title: "Viewer write" }).select();
    if (!write.error) throw new Error("Viewer inserted a task");
    const update = await vic.from("tasks").update({ title: "Viewer edit" }).eq("id", taskA).select();
    if (update.data?.length) throw new Error("Viewer edited a task");
  });

  await step("a share link shows one report without an account", async () => {
    await go("/app/intelligence");
    await button("Share").click();
    const link = await page.getByLabel("Share link").inputValue();
    const visitorContext = await browser.newContext();
    const visitor = await visitorContext.newPage();
    await visitor.goto(link, { waitUntil: "load", timeout: 120000 });
    await visitor.getByText("Read-only report").waitFor();
    await visitorContext.close();
    await page.keyboard.press("Escape");
  });

  await step("log out ends the session", async () => {
    await page.getByRole("button", { name: "Account menu" }).click();
    await page.getByRole("menuitem", { name: "Log out" }).click();
    await page.waitForURL(`${BASE}/`, { timeout: 60000 });
    await go("/app");
    await page.waitForURL("**/login");
  });

  await vicContext.close();
  await bobContext.close();
} finally {
  // Always runs, so test accounts never stay in your project.
  let cleanup = "ok  ";
  const files = wsA ? (await admin.from("uploaded_files").select("storage_path").eq("workspace_id", wsA)).data ?? [] : [];
  if (files.length) await admin.storage.from("workspace-files").remove(files.map((f) => f.storage_path));
  for (const ws of [wsA, wsB].filter(Boolean)) await admin.from("workspaces").delete().eq("id", ws);
  for (const id of Object.values(ids)) {
    const { error } = await admin.auth.admin.deleteUser(id);
    if (error) cleanup = `FAIL (${error.message})`;
  }
  const counts = {};
  for (const table of ["profiles", "workspaces", "tasks", "knowledge_items", "uploaded_files"]) {
    const { count } = await admin.from(table).select("*", { count: "exact", head: true });
    counts[table] = count;
  }
  console.log(`${cleanup} test accounts deleted. Rows left: ${JSON.stringify(counts)}`);
  await browser.close();
}

console.log(`\nBrowser errors: ${errors.length}`);
[...new Set(errors)].slice(0, 12).forEach((e) => console.log(`  ${String(e).slice(0, 240)}`));
const failed = results.filter((r) => r.startsWith("FAIL"));
console.log(`\n${results.length - failed.length} of ${results.length} passed`);
process.exit(failed.length ? 1 : 0);
