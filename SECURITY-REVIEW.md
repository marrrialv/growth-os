# Security review checklist

Growth OS has baseline protections, but **it hasn't had a full security review and shouldn't be considered production-secure yet.** This lists what exists and what the dedicated review should examine.

## In place

- Secrets are server-only. Client code reads only `NEXT_PUBLIC_*` values.
- RLS on every table, tested for cross-workspace reads and writes. Plan, usage and generation tables are read-only for users.
- Server actions validate input with zod and check workspace membership and ownership.
- User-supplied URLs go through `safe-fetch.ts`: scheme and port limits, private-range blocking, validation at DNS lookup time (against rebinding), revalidated redirects, and size and time limits.
- Website and document text is delimited as untrusted in prompts.
- Stripe webhook signature verification and idempotent processing.
- Uploads: allow-list, size limit, magic-byte checks, generated storage paths, and always served as attachments.
- Output is rendered as text, with no `dangerouslySetInnerHTML`. Baseline security headers.

## To review

**Authentication**
- There's no rate limiting or lockout on login and signup. Rely on Supabase's limits, or add them.
- There's no password-reset flow, MFA or session management UI.
- Local mode auth is for development only and must never be exposed. It's blocked in production unless `ALLOW_LOCAL_MODE=true` is set.

**Authorization**
- `create_workspace` is callable directly through PostgREST, which bypasses the plan's workspace limit enforced in the server action. Consider enforcing it in the function.
- RLS doesn't verify that foreign keys stay inside a workspace. Server actions check this, but direct PostgREST writes with the anon key and a user's token could link across workspaces. Consider composite foreign keys or triggers.
- Members can edit nearly all workspace data. Decide whether finer roles are needed.
- Admins can add members by email, and the response reveals whether an email has an account.
- `getAdminDb()` usages should be audited one by one.
- Check that Postgres function grants are as narrow as they should be, including for `anon`.

**AI and cost**
- Credit checks and ledger writes aren't atomic, so concurrent requests can slightly exceed an allowance. Consider a reservation in a transaction.
- The rate limiter is in-memory and per instance. Use a shared store on serverless hosts.
- Review prompt injection from websites and documents: output is rendered as text and can't trigger actions, but it can mislead. Test it.
- Set a spend limit in the Anthropic console.

**Website inspection**
- Review `safe-fetch.ts` for bypasses, including IPv6 edge cases.
- Optional Playwright rendering (off by default) validates request URLs but not the addresses the browser's DNS resolves. Don't enable it without network-level egress controls.
- Consider per-workspace limits on fetches and a robots.txt policy.

**Web platform**
- Add a Content Security Policy.
- Review CSRF exposure of the `/api/*` routes (they rely on cookies with `SameSite=Lax`).
- Add request body limits for `/api/ai/run`.
- Review PostHog and Sentry for captured personal data.

**Data**
- Decide on data retention, export and deletion (GDPR). Account deletion cascades to owned workspaces, but uploaded files in storage aren't removed by that cascade.
- `SUPABASE_SERVICE_ROLE_KEY` handling and rotation.
- `npm audit --omit=dev` currently reports 5 moderate advisories, all from `glob` and `minimatch` under `@sentry/nextjs`'s build tooling. They weren't force-upgraded because the suggested fix is a breaking change. Recheck when Sentry updates.
