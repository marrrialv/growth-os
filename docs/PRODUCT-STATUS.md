# Product status and checklist

The living record of what's built, what's left, and what needs credentials.

- `[x]` built and tested here, by unit tests or the browser walkthrough
- `[~]` built, but never run against the real service, because that needs credentials
- `[ ]` not built

**Growth OS is not production-ready yet.** See "Before launch" at the end of this file.

## Audit findings (November 2026)

**What was solid:** the shared business context, typed AI workflows with labeled fallbacks, workspace isolation through RLS, SSRF protection, Stripe webhook signing, and the task and recommendation loop.

**Structural problems found, all now addressed:**

1. Only three roles, with no read-only access or invitations.
2. Plan limits could be bypassed: `create_workspace` was directly callable, and credit checks weren't atomic.
3. RLS didn't stop rows linking across workspaces through foreign keys.
4. Rate limiting lived in memory, and login had none.
5. Context had no sources, confidence or way to mark something outdated.
6. Recommendations could only become tasks.
7. Tasks had no owners, dependencies, recurrence, comments or history.
8. AI output had no version history or feedback.
9. Analytics was manual only, with no source or freshness shown.
10. Integrations were an "I'd use this" list.
11. Competitor analysis overwrote the previous result.
12. No automation, password reset, invoices, trials, CSP or sitemap.
13. Deleting a workspace left its Stripe subscription running and its files in storage.
14. **Data loss bug, found during this work:** zod applies defaults inside `.partial()`, so completing a task from the board erased its description, notes and due date. Fixed everywhere with `parsePatch`, with a regression test and a browser test.

## Checklist

### Foundations
- [x] Five roles (owner, admin, manager, member, viewer), enforced by RLS and in actions
- [x] Invitations by single-use link, with seat limits
- [~] Invitation emails (the link always works; sending needs `RESEND_API_KEY`)
- [x] Database-level same-workspace checks on foreign keys
- [x] Atomic credit reservation, refunded on failure
- [x] Persistent rate limiting, including login, signup, uploads and shared links
- [x] Workspace creation limited to the server

### Business Intelligence Engine
- [x] Knowledge layer with source, date, confidence and evidence level on every fact
- [x] Separate labels for verified, reported, observed, estimates, hypotheses and recommendations
- [x] Fed by the profile, website audits, competitor readings, CSV imports, integrations, decisions, experiment results and manual entry
- [x] Correct, mark outdated, reject (stays rejected), reconfirm, restore
- [x] Flags facts not confirmed in 90 days, and shows which areas are still unknown
- [x] Workflows read it through the context engine, with website-derived text marked as data
- [ ] Automatic fact extraction from document contents (documents are noted, and their text is used as context)
- [ ] Automatic fact extraction from conversations (decisions are saved deliberately instead)

### Strategist
- [x] Persistent conversations using knowledge, decisions, audits, campaigns, metrics, experiments and tasks
- [x] Recommendations become tasks, projects, experiments, campaigns or goals
- [x] Decision log with reasons, revisit dates and status. Reversed decisions stop steering the AI
- [x] Follow-up suggestions and feedback

### Execution
- [x] Tasks with assignees, priorities, deadlines, recurrence, dependencies (with loop detection), comments and history
- [x] Board, date and timeline views, with per-project progress
- [x] Command center: needs attention, do next, working, not working, opportunities
- [x] Activity feed and notifications for assignments and comments

### Marketing
- [x] Brand voice, guidelines and personas, used by writing workflows
- [x] Campaigns with objective, audience, persona, channels, budget, dates, KPIs and results
- [x] Multi-channel drafting into a campaign, one visible step at a time
- [x] Added formats: blog, SEO plan, repurposing, launch, seasonal, ad creative brief
- [x] Approval states. Only managers and above can approve
- [x] Edit, version history, restore, export, shareable read-only link
- [x] Saved briefs as templates
- [x] Nothing is published or sent, and the UI says so
- [ ] Publishing to social or email platforms (no connector exists; would require explicit authorization)
- [ ] Drag-and-drop content calendar (the Content Planner gives a dated weekly plan)

### Social Creative Studio
- [x] Three ways to start: the business profile, uploaded inspiration (analyzed for style only, with third-party claims flagged), or a described idea with links, screenshots and product details
- [x] Concepts with hook, audience, objective, angle, slide count, look, CTA and why it could work; slides written from the chosen concept
- [x] Instagram 4:5 and 1:1, and TikTok 9:16, each with safe areas, slide limits and minimum text sizes; platform versions are laid out again, not cropped
- [x] Brand kits (logo, five colors, fonts, style, background and image preferences, guidelines), several per workspace, with a default applied automatically
- [x] One Konva renderer for the editor, thumbnails and export, so downloads match what was edited
- [x] Editor: thumbnails with drag to reorder, direct text editing, move and resize, inspector, layers, background, add text, shapes and images, duplicate, delete, undo and redo, autosave with conflict protection, versions and restore
- [x] Natural-language edits that change only the named element; rule-based fallback for simple requests without AI; rewrite one slide, add a variation, or rewrite all
- [x] Preflight before export (safe area, text size, contrast, empty slides, low-resolution images), then PNG or JPG, single files or a ZIP with the caption, at exactly the platform's size
- [x] Library: search, platform and campaign filters, favorites, archive, duplicate, templates (favorite, reuse with new words, or copy the design)
- [x] Connected to recommendations ("Turn into a social carousel"), campaigns (carousels listed on the campaign), tasks ("Plan the post"), Competitor Intelligence (dated findings, kept apart as competitor facts), Marketing Studio and the Content Planner
- [x] Product screens only ever come from the user's uploads; generated images are labeled, never used as screenshots, and the image prompt forbids interfaces and text
- [x] Uploads are decoded and re-encoded on the server (metadata stripped, 12 MB and 2400px caps), served only to workspace members
- [x] Format ideas are labeled as structures, not trend data. `TREND_SOURCES` is where a sourced, dated trend feed would plug in
- [ ] Image generation tested against the live provider (`IMAGE_PROVIDER=openai` is written against the documented API but untested)
- [ ] AI concept, slide and edit quality reviewed with a real `ANTHROPIC_API_KEY` (only the fallbacks have run so far)
- [ ] Direct publishing to Instagram or TikTok (no integration; the studio says so)
- [ ] Trend and competitor-post research with sources (no data source yet)
- [ ] Rich text (mixed weights or colors inside one text box), image cropping inside the editor, and multi-select

### Conversion
- [x] Modes for landing pages, funnels, forms, offers, pricing pages, checkout and A/B ideas
- [x] Experiment library: hypothesis, problem, change, expected impact, confidence, measurement, status, results
- [x] A/B ideas and recommendations can be tracked as experiments
- [x] "Improved" or "worse" can't be recorded without before and after numbers, enforced on the server
- [ ] Statistical significance calculation (the UI tells people a before and after shows what changed, not why)
- [ ] Visual previews and annotated page findings

### Analytics and attribution
- [x] Source and freshness on every metric. Connected data is labeled by service
- [x] CSV import that reports bad rows rather than guessing
- [x] Custom metrics, goal tracking, period comparison, alert limits
- [x] Attribution limits explained on the page
- [x] Suggested metrics specific to each business model (SaaS, ecommerce, agency, creator, digital products, consulting and services)
- [~] Stripe import (API key; connector tested with mocked responses only)
- [~] Google Analytics, Search Console and Shopify import (OAuth built, read-only; never run against the real services)
- [ ] Ad and email platform imports (listed as planned)
- [ ] Date-range filters and dedicated dashboards per area (one KPI board per workspace today)

### Competitors
- [x] Multiple profiles, comparison reports, dated readings with sources
- [x] Change detection between readings, shown as before and after
- [x] Scheduled rechecks through an automation rule
- [x] Reads only public pages through `safe-fetch`. Blocked sites are reported, not worked around

### Automation
- [x] Triggers, conditions, actions, schedules, approval queue, run history, retries with backoff, deduplication
- [x] Plain-English description of each rule before saving
- [x] Can only act inside Growth OS. There's no action that sends, publishes or changes an external system
- [~] Hourly schedule (`vercel.json`, needs `CRON_SECRET` on a deployed host; "Run checks now" works anywhere)

### AI experience
- [x] Version history, refine and regenerate on the same asset
- [x] Feedback per generation, saved prompts, usage tracking, per-workflow model settings
- [x] Monthly cost cap per plan, separate from credits. Owners and admins see the cost
- [x] Provider interface, so a second provider can be added without changing workflows
- [ ] A second provider (only Anthropic is implemented)
- [~] Real model output for the new scopes and formats (needs `ANTHROPIC_API_KEY`; everything here ran through labeled fallbacks)

### Collaboration
- [x] Roles, invitations, role changes, leaving a workspace
- [x] Comments on tasks, experiments and campaigns
- [x] Shared read-only reports, expiring and revocable
- [x] All-workspaces view for agencies, with data kept separate
- [ ] White-label or client-facing portal

### Integrations center
- [x] Encrypted credentials, status, last sync, history, errors, reconnect, disconnect
- [x] Read-only access, and connected and planned shown apart
- [x] Signed OAuth state, Shopify HMAC check, store address validation

### UX
- [x] Reorganized navigation, skip link, loading and error states on new screens
- [x] Mobile overflow check on the main pages
- [ ] A full accessibility audit with a screen reader

### Monetization
- [x] Plans, limits, seats and entitlements configured in one file
- [x] Trial offered once per workspace
- [x] Past-due handling with a banner and notification, cleared on payment
- [x] Workspace deletion cancels the Stripe subscription and removes stored files
- [~] Invoices, upgrades, downgrades and cancellation through Stripe (needs Stripe test keys; webhook logic is unit tested)

### Launch basics
- [x] Terms and privacy pages, written to match how the product works, with blanks visibly bracketed and a draft notice
- [ ] Legal review of those pages (needs a lawyer)
- [x] Terms accepted at signup, enforced on the server, with the version and date recorded
- [x] Support page, help link in the app, and support email on error messages (needs `NEXT_PUBLIC_SUPPORT_EMAIL`)
- [x] Analytics only starts after consent, and session recording is off
- [x] App icon, social sharing image, friendly 404 and error pages
- [x] `npm run launch:check` and a step-by-step guide in `docs/LAUNCH.md`
- [ ] Data export beyond report exports (privacy requests are handled by email for now)

### Engineering
- [x] CSP, HSTS, robots, sitemap and social metadata
- [x] Unit, RLS, automation, webhook and provider tests, plus browser walkthroughs
- [x] Migrations, RLS, storage, login, onboarding and invitations tested on a real Supabase project (`tests/e2e/supabase-live.mjs`), including direct attacks between accounts
- [ ] Signup and password reset emails on real Supabase (the test uses confirmed accounts to avoid emailing fake addresses)

## Before launch

Follow `docs/LAUNCH.md`, and run `npm run launch:check` to see which settings are still missing.
