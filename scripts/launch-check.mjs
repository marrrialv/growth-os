// Reports which launch settings are missing. Reads the environment and .env.local, and never
// prints a value. Run with: npm run launch:check
import { existsSync, readFileSync } from "node:fs";

const fileValues = {};
if (existsSync(".env.local")) {
  for (const line of readFileSync(".env.local", "utf8").split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)$/);
    if (match) fileValues[match[1]] = match[2].trim().replace(/^["']|["']$/g, "");
  }
}
const get = (name) => process.env[name] || fileValues[name] || "";

const REQUIRED = [
  ["Your domain", "NEXT_PUBLIC_APP_URL", (v) => v.startsWith("https://") || "must be your live https:// address"],
  ["Database", "NEXT_PUBLIC_SUPABASE_URL"],
  ["Database", "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY"],
  ["Database", "SUPABASE_SERVICE_ROLE_KEY"],
  ["AI", "ANTHROPIC_API_KEY"],
  ["Payments", "STRIPE_SECRET_KEY", (v) => v.startsWith("sk_live_") || "is a test key, which is fine for testing but can't take real payments"],
  ["Payments", "STRIPE_WEBHOOK_SECRET"],
  ["Payments", "STRIPE_PRICE_STARTER"],
  ["Payments", "STRIPE_PRICE_PRO"],
  ["Payments", "STRIPE_PRICE_AGENCY"],
  ["Email", "RESEND_API_KEY"],
  ["Email", "EMAIL_FROM", (v) => !v.includes("resend.dev") || "still uses Resend's test address, so use your own domain"],
  ["Integrations", "INTEGRATION_ENCRYPTION_KEY", (v) => Buffer.from(v, "base64").length === 32 || "must be 32 bytes, base64-encoded"],
  ["Scheduled work", "CRON_SECRET", (v) => v.length >= 24 || "should be at least 24 characters"],
  ["Support", "NEXT_PUBLIC_SUPPORT_EMAIL"],
  ["Legal pages", "NEXT_PUBLIC_LEGAL_NAME"],
  ["Legal pages", "NEXT_PUBLIC_LEGAL_ADDRESS"],
  ["Legal pages", "NEXT_PUBLIC_LEGAL_JURISDICTION"],
  ["Legal pages", "NEXT_PUBLIC_REFUND_POLICY"],
  ["Legal pages", "NEXT_PUBLIC_LEGAL_REVIEWED", (v) => v === "true" || "set to true only after a lawyer has reviewed the pages"],
];

const OPTIONAL = [
  ["Error reports", "NEXT_PUBLIC_SENTRY_DSN"],
  ["Product analytics, with a cookie banner", "NEXT_PUBLIC_POSTHOG_KEY"],
  ["Google Analytics and Search Console", "GOOGLE_CLIENT_ID"],
  ["Shopify", "SHOPIFY_CLIENT_ID"],
  ["Creative Studio image generation (untested live)", "OPENAI_API_KEY"],
];

let missing = 0;
console.log("\nRequired for launch\n");
for (const [area, name, check] of REQUIRED) {
  const value = get(name);
  const result = !value ? "missing" : check ? check(value) : true;
  if (result === true) console.log(`  ok       ${area}: ${name}`);
  else {
    missing += 1;
    console.log(`  TO DO    ${area}: ${name} ${result === "missing" ? "is missing" : result}`);
  }
}
console.log("\nOptional\n");
for (const [area, name] of OPTIONAL) console.log(`  ${get(name) ? "on " : "off"}      ${area}`);

if (get("ALLOW_LOCAL_MODE") === "true") {
  missing += 1;
  console.log("\n  TO DO    ALLOW_LOCAL_MODE must not be set on a live server");
}
const plans = readFileSync("src/lib/billing/plans.ts", "utf8");
if (plans.includes("initial placeholders")) {
  missing += 1;
  console.log("\n  TO DO    Prices in src/lib/billing/plans.ts are still marked as placeholders. Decide them, then remove that note");
}
console.log(missing ? `\n${missing} thing${missing === 1 ? "" : "s"} left. See docs/LAUNCH.md.\n` : "\nAll settings are in place. Finish the manual tests in docs/LAUNCH.md.\n");
process.exit(missing ? 1 : 0);
