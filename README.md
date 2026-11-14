# Growth OS

An AI-powered business growth workspace for online businesses. It reads your website, learns your business, and connects what it finds to marketing, conversion, pricing, retention, planning and measurement.

## Run it locally

Requires Node.js 22 or later.

```bash
npm install
npm run dev
```

Open http://localhost:3000 and create an account. No configuration is needed: the app starts in **local mode**.

| Service | Without credentials (local mode) | With credentials |
|---|---|---|
| Database and auth | Embedded Postgres (PGlite) in `.data/`, running the same migrations and RLS. Local accounts. | Supabase |
| AI | Real page checks plus templates, labeled "Development preview". No credits used. | Anthropic Claude |
| Billing | Plans can be switched freely on the Subscription settings page | Stripe Checkout, portal and webhooks |
| Email | Skipped and logged | Resend |
| Analytics, errors | Off | PostHog, Sentry |

New workspaces start on Free, so some modules are locked. To try them, go to **Settings → Subscription** and switch plan. It's free in development mode.

Local mode refuses to start in production unless you explicitly set `ALLOW_LOCAL_MODE=true`.

If `.env.local` points at Supabase, `npm run dev:local` still starts in local mode, without editing the file. Use it to try new migrations before applying them to the real project.

## Going to production

Copy `.env.example` to `.env.local` (or your host's settings) and fill it in.

1. **Supabase.** Create a project and apply the migrations with `supabase db push`. Set `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` and `SUPABASE_SERVICE_ROLE_KEY`. Add `<app url>/auth/callback` to the allowed redirect URLs.
2. **Anthropic.** Set `ANTHROPIC_API_KEY`.
3. **Stripe.** Create a recurring price for each paid plan and set `STRIPE_SECRET_KEY`, `STRIPE_PRICE_STARTER`, `STRIPE_PRICE_PRO` and `STRIPE_PRICE_AGENCY`. Point a webhook at `<app url>/api/billing/webhook` for `checkout.session.completed` and `customer.subscription.created`, `.updated` and `.deleted`, and set `STRIPE_WEBHOOK_SECRET`. Enable the customer portal.
4. **Optional.** `RESEND_API_KEY` and `EMAIL_FROM`, `NEXT_PUBLIC_POSTHOG_KEY`, `NEXT_PUBLIC_SENTRY_DSN`.
5. Set `NEXT_PUBLIC_APP_URL` and deploy (Vercel compatible).

Prices and limits live in `src/lib/billing/plans.ts`. The current prices are placeholders.

Read `SECURITY-REVIEW.md` before launch. This app has baseline protections but has **not** had a full security review.

## What's in the product

- **Public site:** home, features, pricing, FAQ, login and signup.
- **Onboarding:** adapts to the business model, then writes a first summary and suggests a next step.
- **Business Intelligence:** website audits, with verified observations kept apart from assumptions.
- **Marketing Studio:** 17 formats, with editing, regeneration, refinement, export and campaigns.
- **Social Creative Studio:** Instagram and TikTok carousels from your business, inspiration or an idea, with brand kits, an editor, natural-language edits, platform versions and PNG, JPG or ZIP export.
- **Growth Strategist:** conversations that draw on saved context and produce structured recommendations.
- **Pricing & Monetization, Onboarding & Retention, Conversion Studio:** structured, saved, exportable outputs.
- **Competitor Intelligence:** public-page profiles, marked observed, inferred or unavailable, plus comparison reports.
- **Analytics:** manual KPIs, trends, period comparison, goal progress, labeled demo data and AI summaries.
- **Growth Planner:** 7, 30 and 90-day plans that create projects and tasks.
- **Projects & Tasks:** board and date views, projects, and task editing.
- **Library:** everything saved in a workspace, with search and filters.
- **Settings:** profile, business, documents, workspace and members, subscription, AI usage, notifications, integrations and account.

## Tests

```bash
npm test
```

Covers RLS isolation (real migrations in embedded Postgres), SSRF protection, every workflow's schema and fallback, the Claude request and failure handling against a fake API server, Stripe signature checks and idempotency, upload validation and analytics calculations.

```bash
npm run test:e2e
```

Runs a full product walkthrough in the machine's Chrome. Start `npm run dev` first. Writes screenshots to `.data/shots`.

## Integrations setup

Without credentials, the Integrations page says each service isn't set up yet. Metrics still work through manual entry and CSV import.

1. **Stripe:** set `INTEGRATION_ENCRYPTION_KEY`. Each customer pastes a restricted, read-only key on the Integrations page.
2. **Google Analytics and Search Console:** create an OAuth client in Google Cloud, enable both APIs, add the redirect URLs from `.env.example`, and set `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`. Google requires app verification for production use.
3. **Shopify:** create an app in the Partner dashboard with the `read_orders` scope, add the redirect URL, and set `SHOPIFY_CLIENT_ID` and `SHOPIFY_CLIENT_SECRET`.

Set `CRON_SECRET` so scheduled sync and automations can run. See `docs/OPERATIONS.md`.

## Status

`docs/PRODUCT-STATUS.md` lists what's built, what still needs a live test, and what isn't built. **Growth OS isn't production-ready yet.** Follow `docs/LAUNCH.md` to launch, and run `npm run launch:check` to see which settings are missing.