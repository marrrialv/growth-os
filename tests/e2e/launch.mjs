// Launch basics: legal pages, signup consent, support, 404s, icons, sharing image and analytics consent.
// Needs a running server (npm run dev). To test the analytics banner, run the server and this script
// with NEXT_PUBLIC_POSTHOG_KEY=phc_test and EXPECT_ANALYTICS=true. Requests to PostHog are blocked here.
import { BASE, launch, requireLocalMode, shot } from "./lib.mjs";

requireLocalMode();

const { browser, page, errors } = await launch();
page.setDefaultTimeout(30000);
const results = [];

async function step(name, fn) {
  try {
    await fn();
    results.push(`ok   ${name}`);
  } catch (error) {
    results.push(`FAIL ${name}: ${String(error.message).split("\n")[0]}`);
    await shot(page, `launch-fail-${name.replace(/\W+/g, "-")}`).catch(() => {});
  }
  console.log(results[results.length - 1]);
}
const go = (path, p = page) => p.goto(`${BASE}${path}`, { waitUntil: "load", timeout: 120000 }).then(() => p.waitForTimeout(700));

await step("legal and support pages load and are linked from the footer", async () => {
  for (const [path, heading] of [["/terms", "Terms of Service"], ["/privacy", "Privacy Policy"], ["/support", "Help and support"]]) {
    await go(path);
    await page.getByRole("heading", { name: heading, level: 1 }).waitFor();
    await shot(page, `legal${path.replace("/", "-")}`);
  }
  await go("/");
  const footer = page.locator("footer");
  for (const name of ["Terms of Service", "Privacy Policy", "Help and support"]) await footer.getByRole("link", { name }).waitFor();
});

await step("a blank detail shows as a bracket, never as a made-up answer", async () => {
  await go("/terms");
  const text = await page.locator("main").innerText();
  if (!process.env.NEXT_PUBLIC_LEGAL_NAME && !text.includes("[your company name]")) throw new Error("Missing company name isn't marked");
  if (!process.env.NEXT_PUBLIC_LEGAL_REVIEWED) await page.getByText("hasn't been reviewed by a lawyer").waitFor();
});

await step("signup needs the terms accepted, in the browser and on the server", async () => {
  await go("/signup");
  await page.fill("#fullName", "Terms Tester");
  await page.fill("#email", `terms-${Date.now()}@example.com`);
  await page.fill("#password", "password123");
  await page.getByRole("button", { name: "Create account" }).click();
  await page.waitForTimeout(800);
  if (!page.url().includes("/signup")) throw new Error("The browser let signup through");
  await page.evaluate(() => document.querySelector("#terms").removeAttribute("required"));
  await page.getByRole("button", { name: "Create account" }).click();
  await page.getByText("Please accept the Terms").waitFor();
  if (!page.url().includes("/signup")) throw new Error("The server let signup through");
  if (!(await page.inputValue("#email")).startsWith("terms-")) throw new Error("A rejected signup wiped what was typed");
  await page.check("#terms");
  await shot(page, "signup-terms");
  await page.getByRole("button", { name: "Create account" }).click();
  await page.waitForURL("**/onboarding", { timeout: 90000 });
});

await step("help is one click away in the app", async () => {
  await page.getByRole("button", { name: "I already have a business running" }).click();
  await page.fill("#name", "Help Co");
  await page.getByRole("button", { name: "E-commerce store" }).click();
  await page.getByRole("button", { name: "Continue" }).click();
  await page.fill("#desc", "Shelves.");
  await page.fill("#products", "Shelves");
  await page.fill("#audience", "Renters");
  await page.getByRole("button", { name: "Continue" }).click();
  await page.fill("#goal", "More orders");
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByRole("button", { name: "Create workspace" }).click();
  await page.getByText("Here's what we understand").waitFor({ timeout: 90000 });
  await go("/app");
  await page.getByRole("button", { name: "Account menu" }).click();
  await page.getByRole("menuitem", { name: "Help and support" }).click();
  await page.waitForURL("**/support");
});

await step("unknown pages and expired links get a friendly 404", async () => {
  const response = await page.goto(`${BASE}/nothing-here`, { waitUntil: "load" });
  if (response.status() !== 404) throw new Error(`Returned ${response.status()}`);
  await page.getByRole("heading", { name: "We can't find that page" }).waitFor();
  await shot(page, "not-found");
  const share = await page.goto(`${BASE}/share/nonsense-token`, { waitUntil: "load" });
  if (share.status() !== 404) throw new Error(`Bad share link returned ${share.status()}`);
  await page.getByRole("heading", { name: "We can't find that page" }).waitFor();
});

await step("the icon and sharing images are in place", async () => {
  await go("/");
  const html = await page.content();
  for (const needle of ['rel="icon"', 'rel="apple-touch-icon"', 'property="og:image"', 'name="twitter:image"', 'content="summary_large_image"']) {
    if (!html.includes(needle)) throw new Error(`Missing ${needle}`);
  }
  const image = await page.locator('meta[property="og:image"]').getAttribute("content");
  const response = await page.request.get(image.replace(/^https?:\/\/[^/]+/, BASE));
  if (response.status() !== 200 || response.headers()["content-type"] !== "image/png") throw new Error("Sharing image didn't load");
  const preview = await page.context().newPage();
  await preview.setViewportSize({ width: 1200, height: 630 });
  await preview.goto(image.replace(/^https?:\/\/[^/]+/, BASE));
  await preview.screenshot({ path: ".data/shots/share-card.png" });
  await preview.close();
  for (const stale of ["/next.svg", "/vercel.svg"]) {
    if ((await page.request.get(`${BASE}${stale}`)).status() === 200) throw new Error(`${stale} is still there`);
  }
});

await step("new pages are in the sitemap", async () => {
  const body = await (await page.request.get(`${BASE}/sitemap.xml`)).text();
  for (const path of ["/terms", "/privacy", "/support"]) if (!body.includes(path)) throw new Error(`${path} isn't listed`);
});

if (process.env.EXPECT_ANALYTICS === "true") {
  await step("analytics stays off until someone accepts, and stops on decline", async () => {
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const visitor = await context.newPage();
    const calls = [];
    await context.route(/posthog\.com/, (route) => {
      calls.push(route.request().url());
      return route.abort();
    });
    const banner = visitor.getByRole("dialog", { name: "Cookie choices" });

    await go("/", visitor);
    await banner.waitFor();
    await shot(visitor, "cookie-banner");
    await visitor.waitForTimeout(1500);
    if (calls.length) throw new Error(`PostHog contacted before any choice: ${calls[0]}`);

    await banner.getByRole("button", { name: "Decline" }).click();
    await go("/pricing", visitor);
    await visitor.waitForTimeout(1500);
    if (calls.length) throw new Error("PostHog contacted after declining");
    if (await banner.count()) throw new Error("Banner came back after a choice");

    await visitor.locator("footer").getByRole("button", { name: "Cookie settings" }).click();
    await banner.getByRole("button", { name: "Accept" }).click();
    await visitor.waitForTimeout(2500);
    if (!calls.length) throw new Error("Accepting didn't start analytics");

    await go("/features", visitor);
    if (await banner.count()) throw new Error("Banner came back after accepting");
    await context.close();
  });
} else {
  await step("with no analytics configured, there's no banner and nothing loads", async () => {
    const calls = [];
    page.on("request", (r) => { if (r.url().includes("posthog.com")) calls.push(r.url()); });
    await go("/");
    await page.waitForTimeout(1200);
    if (await page.getByRole("dialog", { name: "Cookie choices" }).count()) throw new Error("Banner shown with no analytics");
    if (calls.length) throw new Error("PostHog was contacted");
  });
}

await browser.close();
const real = errors.filter((e) => !/404|posthog|ERR_FAILED/i.test(String(e)));
console.log(`\nConsole errors: ${real.length}`);
real.slice(0, 8).forEach((e) => console.log(`  ${String(e).slice(0, 220)}`));
const failed = results.filter((r) => r.startsWith("FAIL"));
console.log(`${results.length - failed.length} of ${results.length} passed`);
process.exit(failed.length ? 1 : 0);
