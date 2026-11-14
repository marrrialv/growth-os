# Operations

How to run Growth OS once it's deployed. None of this has been exercised on a live deployment yet.

## Scheduled work

`GET /api/cron/automation` syncs integrations, runs retries, overdue checks, KPI limits and scheduled rules, and prunes old rate-limit counters. `vercel.json` calls it once a day at 06:00 UTC, because Vercel's free Hobby plan only allows daily cron jobs. Daily, weekly and monthly rules still run on time, but a failed automation waits until the next day to retry. On Vercel Pro, change the schedule to `0 * * * *` to run hourly. It refuses every request until `CRON_SECRET` is set. Elsewhere, call it with `Authorization: Bearer $CRON_SECRET`.

## Secrets

| Secret | If it leaks | Rotation |
| --- | --- | --- |
| `SUPABASE_SERVICE_ROLE_KEY` | Full database access | Rotate in Supabase, redeploy |
| `ANTHROPIC_API_KEY` | Spend on your account. Set a limit in the Anthropic console | Rotate, redeploy |
| `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` | Billing access, forged events | Roll in Stripe, redeploy |
| `INTEGRATION_ENCRYPTION_KEY` | Customer credentials can be decrypted if the database also leaks | See below |
| `CRON_SECRET` | Someone can trigger scheduled work early | Replace, redeploy |

Rotating `INTEGRATION_ENCRYPTION_KEY` makes stored credentials unreadable, so those connections show an error and must be reconnected. There's no re-encryption tool yet.

Stripe customer keys are restricted, read-only keys. Google and Shopify scopes are read-only.

## Backups and recovery

- **Database:** the Supabase Free plan has no backups. The Pro plan includes up to 7 days of daily backups automatically, and point-in-time recovery is available on paid plans. Test a restore into a separate project before launch, and at least quarterly after.
- **Files:** uploaded documents live in the `workspace-files` Supabase Storage bucket. Supabase backups don't include storage objects, so copy the bucket separately if those files matter.
- **Webhooks:** Stripe retries failed events for three days. Processing is idempotent, so replaying events from the dashboard after an outage is safe.
- **Stripe is the source of truth for billing:** after a restore, compare subscriptions with Stripe.

## Monitoring

- Set `NEXT_PUBLIC_SENTRY_DSN` for error reporting.
- Watch for these in server logs: `reached its AI cost limit`, `Integration sync failed`, `Automation event failed`, `Rate limit check failed`.
- `ai_generations` records model, tokens, cost, duration and failures per run. `ai_feedback` records ratings.
- The rate limiter fails open if the database is unavailable, so an outage doesn't lock everyone out. Treat that log line as urgent.

## Deleting data

- Deleting a workspace cancels its Stripe subscription, removes stored files, and cascades through the database.
- Deleting an account removes the workspaces it owns.
- Disconnecting an integration deletes its credentials. Imported numbers stay, labeled with their source.

## Changing the database

Add a new file in `supabase/migrations`. Never edit one that has been applied. In local mode, restart the server to apply it. For anything touching a workspace-scoped table, add an RLS test.
