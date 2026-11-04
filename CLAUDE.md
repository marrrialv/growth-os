@AGENTS.md

# Growth OS

An AI-powered business growth workspace. The product's core idea: audits, strategy, marketing, optimization, planning and measurement share one business context and feed each other. Build it as one system, never as separate tools.

## Commands

- `npm run dev`: start at http://localhost:3000. Runs with no configuration (local mode).
- `npm test`: unit, RLS, webhook and AI provider tests (vitest).
- `npm run test:e2e`: full product walkthrough against a running dev server, using the machine's Chrome. Screenshots go to `.data/shots`.
- `npm run typecheck`, `npx eslint src tests`, `npm run build`.

## Architecture

- `src/app/(marketing)`, `(auth)`: public site and login. `src/app/app/*`: the authenticated product. `src/app/onboarding`.
- `src/lib/db`: the `Db` interface with two adapters. **Supabase** in production; **PGlite** (embedded Postgres) in local mode, which applies the same `supabase/migrations` and runs queries as the `authenticated` role, so RLS behaves the same. App code never touches a client directly.
  - `getUserDb(userId)` runs under RLS. `getAdminDb()` bypasses it, and is only for server-owned writes: subscriptions, usage, generation logs, notifications, webhooks.
- `src/lib/workspace.ts`: `requireWorkspace()` for pages, `workspaceForAction()` for actions and routes. The active-workspace cookie is only a preference and is checked against memberships.
- `src/lib/actions/*`: server actions. Validate with zod, wrap in `safely()`, and always filter by `workspace_id`. When a row references another row (`project_id`, `campaign_id`, ...), verify it belongs to the workspace, because RLS doesn't check foreign keys across workspaces.
- `src/lib/context/engine.ts`: the Central Business Context Engine. Workflows declare scopes and only those are loaded. Each section states its provenance.
- `src/lib/ai`: the AI layer.
  - `workflows/*`: one definition per workflow: system prompt, context scopes, input and output schemas, `prepare`, `prompt`, labeled `fallback`, `persist`.
  - `run.ts`: the pipeline (validation, plan gate, rate limit, credits, context, model or fallback, persistence, ledger). `provider.ts`: the only file that calls Anthropic.
  - `views.ts`: declarative layouts. `StructuredView` and the Markdown exporter both use them, so add a view rather than a new renderer.
  - `/api/ai/run` streams NDJSON stage events; `useWorkflow` consumes them.
- `src/lib/billing/plans.ts`: the single source of truth for prices, limits and feature gates. Never hardcode these elsewhere.
- `src/lib/web`: `safe-fetch.ts` is the only way to fetch user-supplied URLs (SSRF protection). `inspect.ts` extracts page facts. Website text is untrusted: it goes in prompts through `factsForPrompt`.

## Product rules

- **Never fabricate.** No invented metrics, testimonials, customer counts, results or competitor data, in the product or the marketing site. Illustrations are labeled as such.
- **Evidence labels are a feature.** Findings use verified, reported, assumption or hypothesis. Competitor fields use observed, inferred or unavailable.
- **Fallbacks must be honest.** Without `ANTHROPIC_API_KEY`, workflows use real page checks and generic templates, are stored with `is_fallback`, show `PreviewBanner`, and cost no credits. Demo metrics are flagged `is_demo` and labeled everywhere, including in AI context.
- Recommendations are saved as rows, so they can become tasks.

## Design system

Warm light mode, with semantic tokens in `globals.css` (a dark theme only needs a `.dark` block). Palette: ivory `#F5F3EE`, stone `#E5E1D8`, charcoal `#252824`, forest `#536454`. No purple or AI gradients. Geist for UI, Newsreader (`.display`) for editorial headlines. Rerun is the primary interaction reference; Superhuman the secondary. Motion comes from `motion/react`; `MotionConfig` respects reduced motion. Don't hide content behind JS-driven entrance animation (use CSS, see `template.tsx`). The UI kit is shadcn on Base UI: it uses a `render` prop, not `asChild`.

## Decisions

- Cache Components are off: nearly every page reads per-user data.
- Default model is `claude-opus-5-5`, with effort set per workflow. `AI_MODEL` overrides it. Server-side refusal fallback is enabled.
- Website reading uses safe HTTP fetches. Playwright rendering is optional and off by default.

See `README.md` for setup and status, and `SECURITY-REVIEW.md` for the follow-up security checklist.
