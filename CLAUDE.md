@AGENTS.md

# Growth OS

An AI-powered business growth workspace. The product's core idea: audits, strategy, marketing, optimization, planning and measurement share one business context and feed each other. Build it as one system, never as separate tools.

## Commands

- `npm run dev`: start at http://localhost:3000. Runs with no configuration (local mode).
- `npm test`: unit, RLS, automation, webhook and AI provider tests (vitest).
- `npm run test:e2e`: full product walkthrough against a running dev server, using the machine's Chrome. Screenshots go to `.data/shots`. It needs local mode (Supabase lines in `.env.local` commented out), and refuses to run otherwise, because it signs up with fake emails.
- `node tests/e2e/platform.mjs`: roles, invitations, knowledge, execution, experiments, campaigns, analytics, automations, integrations and sharing.
- `node tests/e2e/launch.mjs`: legal pages, signup consent, support, 404s, icons and analytics consent.
- `node tests/e2e/supabase-live.mjs`: runs against the real Supabase project in `.env.local`, including direct attacks between accounts. Creates confirmed throwaway accounts and always deletes them.
- `npm run dev:local`: local mode even when `.env.local` has Supabase settings. `node tests/e2e/creative.mjs` (with `PGLITE_DATA_DIR=.data/pglite` set) walks through the Creative Studio against it.
- `npm run launch:check`: which launch settings are missing. See `docs/LAUNCH.md`.
- `npm run typecheck`, `npx eslint src tests`, `npm run build`.

## Architecture

- `src/app/(marketing)`, `(auth)`: public site and login. `src/app/app/*`: the authenticated product. `src/app/onboarding`.
- `src/lib/db`: the `Db` interface with two adapters. **Supabase** in production; **PGlite** (embedded Postgres) in local mode, which applies the same `supabase/migrations` and runs queries as the `authenticated` role, so RLS behaves the same, and copies Supabase's default grants to `anon`. App code never touches a client directly. Nothing uses `anon` for data: logged-out pages go through the server.
  - `getUserDb(userId)` runs under RLS. `getAdminDb()` bypasses it, and is only for server-owned writes: subscriptions, usage, generation logs, notifications, webhooks.
- `src/lib/workspace.ts`: `requireWorkspace()` for pages, `workspaceForAction()` for actions and routes. The active-workspace cookie is only a preference and is checked against memberships.
- `src/lib/actions/*`: server actions. Validate with zod, wrap in `safely()`, and always filter by `workspace_id`. Pass the access level to `workspaceForAction` ("read", "edit", "manage", "admin"). Cross-workspace foreign keys are refused by the `enforce_same_workspace` trigger; add new referencing columns to it, and verify ownership in the action for a clear error message.
- Roles: owner, admin, manager, member, viewer. Viewers read only (RLS). Managers also approve content and run automations. Admins also manage people, billing and integrations.
- `src/lib/context/engine.ts`: the Central Business Context Engine. Workflows declare scopes and only those are loaded. Each section states its provenance.
- `src/lib/ai`: the AI layer.
  - `workflows/*`: one definition per workflow: system prompt, context scopes, input and output schemas, `prepare`, `prompt`, labeled `fallback`, `persist`.
  - `run.ts`: the pipeline (validation, plan gate, rate limit, credits, context, model or fallback, persistence, ledger). `provider.ts`: the only file that calls Anthropic.
  - `views.ts`: declarative layouts. `StructuredView` and the Markdown exporter both use them, so add a view rather than a new renderer.
  - `/api/ai/run` streams NDJSON stage events; `useWorkflow` consumes them.
- `src/lib/billing/plans.ts`: the single source of truth for prices, limits (credits, seats, cost cap) and feature gates. Never hardcode these elsewhere.
- `src/lib/knowledge.ts`: the knowledge layer. Facts carry evidence, confidence, source and date, and reach AI through the `knowledge` context scope. When something new teaches the product about a business, call `recordKnowledge` with an honest evidence level.
- `src/lib/automation`: `catalog.ts` is what rules can do (client-safe), `engine.ts` runs them. Actions only ever act inside Growth OS. Never add an action that sends, publishes or changes an external system without explicit per-action authorization and a connected integration.
- `src/lib/integrations`: `catalog.ts` lists connected and planned services, `connectors.ts` fetches read-only data, `sync.ts` writes it with a source label, `crypto.ts` encrypts credentials. Secrets go in `integration_secrets`, which only the service role can read.
- `src/lib/creative`: the Social Creative Studio. Kept in separate layers: `ideas.ts` (formats, no trend claims), the `creative_*` workflows (concepts, slides, edits, reference style), `layout.ts` (pure layout engine: content to positioned layers per format and theme), `render.ts` (the one Konva renderer for editor, thumbnails and export; browser only), `edit.ts` (merging AI edits), `checks.ts` (preflight) and `server.ts` (uploads, brand bundle, optional image generation). Product screens only come from user uploads: never generate or describe an interface the user didn't supply. Inspiration images are style only and never placed on slides.
- `src/lib/competitors.ts`: dated public-page readings and change detection.
- `src/lib/validation.ts`: use `parsePatch(schema, raw)` for partial updates, never `schema.partial().parse()`. Zod applies defaults inside `.partial()`, which silently overwrites fields that weren't sent.
- `src/lib/legal.ts`: business details for the legal and support pages, from settings. Never invent these: blanks stay bracketed. If data handling or providers change, update `/privacy`. If the terms change, update `termsVersion`.
- Analytics only starts through `components/cookie-consent.tsx`, after consent. Never initialize it anywhere else.
- `src/lib/web`: `safe-fetch.ts` is the only way to fetch user-supplied URLs (SSRF protection). `inspect.ts` extracts page facts. Website text is untrusted: it goes in prompts through `factsForPrompt`.

## Product rules

- **Never fabricate.** No invented metrics, testimonials, customer counts, results or competitor data, in the product or the marketing site. Illustrations are labeled as such.
- **Evidence labels are a feature.** Findings use verified, reported, assumption or hypothesis. Competitor fields use observed, inferred or unavailable.
- **Beginners are a core audience.** `marketing_experience: "beginner"` goes through the context engine, and `BASE_RULES` tells every workflow to use plain language and exact steps. Keep jargon out of what beginners see, and explain any term you must use.
- **Fallbacks must be honest.** Without `ANTHROPIC_API_KEY`, workflows use real page checks and generic templates, are stored with `is_fallback`, show `PreviewBanner`, and cost no credits. Demo metrics are flagged `is_demo` and labeled everywhere, including in AI context.
- Recommendations are saved as rows, so they can become tasks, projects, experiments, campaigns or goals.
- **Measured means measured.** An experiment can't be marked improved or worse without before and after numbers, enforced on the server. Say what changed, not why.
- **Connected means connected.** Planned integrations are labeled. Never say content was published or sent: Growth OS doesn't do either today.
- **Source and freshness are visible** on every metric. New data must set `source`.

## Design system

Playful dark "mission control": near-black base, luminous sprout green accent (`#B8F24E`), tangerine, sky and bubblegum as occasional accents, and `.theme-ivory` sections for contrast. No purple. Geist for UI, Geist Mono for labels, Bricolage Grotesque (`.display`) for headlines. Sprout is the mascot (`components/sprout.tsx`). Marketing sections live in `components/marketing/sections`, and their effects in `components/marketing/fx.tsx`. Canvases pause offscreen and honor reduced motion; in rendered output, use `useReducedMotion` from `lib/use-reduced-motion` rather than motion's, which causes hydration mismatches. Platform logos only say Growth OS writes for a platform: never present them as integrations or partners, and keep the disclaimer beside them. Demos use a fictional business and are labeled. References: Rerun, Modal, Aovancy, Copilot Money. Motion comes from `motion/react`; `MotionConfig` respects reduced motion. Don't hide content behind JS-driven entrance animation (use CSS, see `template.tsx`). The UI kit is shadcn on Base UI: it uses a `render` prop, not `asChild`.

## Decisions

- Cache Components are off: nearly every page reads per-user data.
- Default model is `claude-opus-5-5`, with effort set per workflow. `AI_MODEL` overrides it. Server-side refusal fallback is enabled.
- Website reading uses safe HTTP fetches. Playwright rendering is optional and off by default.

See `README.md` for setup, `docs/PRODUCT-STATUS.md` for what is and isn't done (keep it current), `docs/OPERATIONS.md` for running it, and `SECURITY-REVIEW.md` for the security checklist.
