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
- Output is rendered as text, with no `dangerouslySetInnerHTML`. Security headers, HSTS and a CSP.
- Five roles enforced by RLS. Viewers can't write. `create_workspace` and other privileged functions can only be called by the service role.
- A trigger refuses rows whose foreign keys point at another workspace.
- Credits are reserved atomically. Rate limits are stored in the database and cover login, signup, password reset, invitations, uploads, shared links and AI runs.
- Invitation and share tokens are random, and stored only as hashes. Invitations are single-use, bound to one email and expire. Share links expire and can be revoked.
- Integration credentials are AES-256-GCM encrypted, in a table only the service role can read. OAuth state is signed. Scopes are read-only. Shopify callbacks are HMAC-checked and store addresses validated.
- Automations can't act outside Growth OS. AI-spending actions default to requiring approval.
- Internal redirects after login are limited to invitation paths. The auth callback only accepts internal paths.

## To review

**Authentication**
- There's no MFA or session management UI. Password reset is built but untested against real Supabase email.
- Login is rate limited by IP and email, without permanent lockout.
- Local mode auth is for development only and must never be exposed. It's blocked in production unless `ALLOW_LOCAL_MODE=true` is set.

- Rate limits by IP trust `x-forwarded-for`, which is safe only behind a proxy that overwrites it, as Vercel does. Check this on any other host.

**Authorization**
- Check the `enforce_same_workspace` trigger covers every referencing column, including any added later.
- `getAdminDb()` usages should be audited one by one. There are more now: team actions, automation, integrations, activity and shared reports.
- The automation engine runs AI workflows as the workspace owner. Review that a member can't use a rule to exceed what they could do directly. Rule management requires manager or above.
- Grants were tightened after a real Supabase check found `anon` could run privileged functions (migration 0007). Tests now fail if `anon` can reach any table or function. Recheck after adding any new schema.

**AI and cost**
- Review prompt injection from websites and documents, including through the knowledge layer, which now stores statements derived from those pages. Output is rendered as text and can't trigger actions, but it can mislead. Test it with a real model.
- The monthly cost cap reads recorded costs, so simultaneous runs can overshoot slightly. It's a safety net, and credits are the exact limit.
- Set a spend limit in the Anthropic console.

**Integrations**
- Review the OAuth flows against the real providers, including token refresh and revocation.
- Disconnecting deletes credentials locally, but doesn't revoke the grant at Google or Shopify. Consider revoking.
- Rotating the encryption key currently requires everyone to reconnect.

**Shared links**
- A share link gives read access to one report for 30 days to anyone who has it. Decide whether that default suits you.

**Website inspection**
- Review `safe-fetch.ts` for bypasses, including IPv6 edge cases.
- Optional Playwright rendering (off by default) validates request URLs but not the addresses the browser's DNS resolves. Don't enable it without network-level egress controls.
- Consider per-workspace limits on fetches and a robots.txt policy.

**Consent records**
- Terms acceptance is stored on `profiles`, which people can update for themselves. Consider making those two columns server-only if you ever need them as evidence.

**Web platform**
- The CSP allows inline scripts because Next.js needs them without nonces. Consider moving to nonces.
- `connect-src` lists Supabase, PostHog and Sentry domains. Narrow it to your real hosts.
- Review CSRF exposure of the `/api/*` routes (they rely on cookies with `SameSite=Lax`).
- Add request body limits for `/api/ai/run`.
- Review PostHog and Sentry for captured personal data.

**Data**
- Decide on data retention, export and deletion (GDPR). Deleting a workspace or an account removes the stored files and cancels billing for each owned workspace.
- `SUPABASE_SERVICE_ROLE_KEY` handling and rotation.
- `npm audit --omit=dev` currently reports 5 moderate advisories, all from `glob` and `minimatch` under `@sentry/nextjs`'s build tooling. They weren't force-upgraded because the suggested fix is a breaking change. Recheck when Sentry updates.
