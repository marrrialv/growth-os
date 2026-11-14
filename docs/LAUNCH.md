# Launch guide

Follow this in order. `npm run launch:check` shows which settings are still missing, without printing their values.

Put settings in your host's environment variables. For local testing, use `.env.local`, which git ignores. Never commit real keys. `.env.example` lists every setting.

## 1. Back up the code

1. Create a **private** GitHub repository.
2. Add it as a remote and push `main` and `redesign-playful-ui`.
3. Merge `redesign-playful-ui` into `main`.

## 2. Database and login (Supabase)

1. Create a project at supabase.com.
2. Apply the migrations: `npx supabase link`, then `npx supabase db push`. The migration history is already recorded on the `growth` project, so this only applies new ones.
3. Set `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` and `SUPABASE_SERVICE_ROLE_KEY`. The last one has full access, so keep it server-side only.
4. Under Authentication, URL Configuration, set the Site URL to your domain, and add `https://YOURDOMAIN/auth/callback` as a redirect URL. Remove `http://localhost:3000/auth/callback` from the live project, and use a separate project for local work.
5. Upgrade the project to the Pro plan before real customers use it. The Free plan has no backups at all, and Pro includes daily backups automatically, with no setting to turn on. Check them under Database, Backups.

## 3. Hosting and domain

1. Import the repository into Vercel.
2. Add your domain, then set `NEXT_PUBLIC_APP_URL=https://YOURDOMAIN`.
3. Generate the two secrets below, and add them as settings:

```bash
node -e "console.log('INTEGRATION_ENCRYPTION_KEY=' + require('crypto').randomBytes(32).toString('base64')); console.log('CRON_SECRET=' + require('crypto').randomBytes(32).toString('hex'))"
```

Back up `INTEGRATION_ENCRYPTION_KEY` somewhere safe. If it's lost, every customer has to reconnect their integrations.

## 4. AI (Anthropic)

1. Create an API key and set `ANTHROPIC_API_KEY`.
2. **Set a monthly spending limit in the Anthropic console** before anyone else can use the app.
3. Test each workflow on two or three real businesses: website audit, Strategist, Marketing Studio, Content Planner, Launch Path, pricing, retention, conversion, competitor analysis and comparison, growth plan and performance summary. Is it specific? Does it invent anything? Would you pay for it?
4. Note the cost of each run, shown in Settings under Usage. You need these numbers for step 5.

### Creative Studio

1. Apply migration `0008_creative_studio.sql` (step 2 covers it).
2. Try the studio with a real key: three concepts, a generated carousel, a few edits ("make the headline larger", "more premium", "use my product screenshot"), a TikTok version and a ZIP export. Check the slides never describe features the business doesn't have.
3. Image generation is optional and off by default. To turn it on, set `IMAGE_PROVIDER=openai`, `OPENAI_API_KEY` and optionally `IMAGE_MODEL`, then generate a carousel and check the backgrounds. It hasn't been tested against the live service yet. Each image reserves 2 credits and refunds them if it fails. Set a spending limit with that provider too.

## 5. Pricing and limits

In `src/lib/billing/plans.ts`, using the costs from step 4:

1. Decide real prices, and remove the "initial placeholders" note. Also remove the sentence about placeholders at the bottom of the plans list in `src/components/app/settings-client.tsx`.
2. **Lower `costCapUsd`.** The current caps are higher than the prices ($40 on $29, $120 on $79, $400 on $199), so a heavy user could cost more than they pay.
3. Check the Free plan. Every free account can currently cost up to $5 a month.
4. Consider a cheaper model for simple workflows, with settings like `AI_MODEL_ANALYTICS_SUMMARY`.

## 6. Payments (Stripe)

Use **test mode** first.

1. Create Starter, Pro and Agency products with monthly prices, and set `STRIPE_PRICE_STARTER`, `STRIPE_PRICE_PRO` and `STRIPE_PRICE_AGENCY`.
2. Add a webhook to `https://YOURDOMAIN/api/billing/webhook` with these events: `checkout.session.completed`, `customer.subscription.created`, `customer.subscription.updated`, `customer.subscription.deleted`, `invoice.payment_failed` and `invoice.paid`. Set `STRIPE_WEBHOOK_SECRET`.
3. Turn on the customer portal, and allow cancelling and switching plans.
4. Test all of these: a checkout, a trial, an upgrade, a downgrade, a failed payment (card `4000 0000 0000 0341`), a cancellation, and deleting a workspace with an active plan.
5. Repeat the setup in live mode with real keys.

## 7. Email (Resend)

1. Verify your domain in Resend, and set `RESEND_API_KEY` and `EMAIL_FROM`.
2. Create the address you'll use for support, and set `NEXT_PUBLIC_SUPPORT_EMAIL`.
3. Test signup confirmation, password reset and a team invitation. Check that they don't land in spam.
4. Supabase sends its own login emails. Point its SMTP settings at Resend, because its built-in sender is heavily limited.

## 8. Legal

`/terms` and `/privacy` are **drafts written to match how the product works. They aren't legal advice.**

1. Set `NEXT_PUBLIC_LEGAL_NAME`, `NEXT_PUBLIC_LEGAL_ADDRESS`, `NEXT_PUBLIC_LEGAL_JURISDICTION` and `NEXT_PUBLIC_REFUND_POLICY`.
2. **Have a lawyer review both pages.** Ask specifically about:
   - Limitation of liability and consumer law where your customers live
   - GDPR, if you'll have EU or UK customers: lawful bases, international transfers, and whether you need a data processing agreement for business customers
   - Reading competitors' public pages
   - Automatic renewal and refund rules
3. Sign data processing agreements with your providers where offered, and check that each provider's current terms match the Privacy Policy, especially how Anthropic handles API data.
4. If you use a host or email provider other than those listed, update the Privacy Policy.
5. After the review, set `NEXT_PUBLIC_LEGAL_REVIEWED=true`, which removes the draft notice.
6. If the terms change later, update `termsVersion` and `updated` in `src/lib/legal.ts`.

## 9. Monitoring and analytics

1. Create a Sentry project and set `NEXT_PUBLIC_SENTRY_DSN`. Do this before the beta, so you can see what breaks.
2. Optional: set `NEXT_PUBLIC_POSTHOG_KEY`. The cookie banner appears automatically, and analytics only starts after someone accepts.
3. Check `connect-src` in `next.config.ts` covers your real analytics and error-reporting addresses.

## 10. Integrations

You can launch without Google and Shopify. Until they're set up, those cards say they aren't available, and people use manual entry, CSV import and Stripe.

Google requires app verification, which can take weeks. Start it early if your customers need it. See "Integrations setup" in the README.

## 11. Final checks

1. `npm run launch:check` shows nothing left to do.
2. `npm test` passes.
3. On the live site, with a new account, go through: signup, onboarding, an audit, a recommendation turned into a task, inviting a second person, and deleting that test account.
4. **Check isolation on real Supabase:** run `node tests/e2e/supabase-live.mjs`. It attacks one test account from another, and deletes both afterward.
5. Restore a backup into a separate project, following `docs/OPERATIONS.md`.
6. Get an independent security review. `SECURITY-REVIEW.md` lists what to cover.

## 12. Launch small

1. Invite 5 to 10 real businesses as a private beta, and talk to them.
2. Watch Sentry, AI costs and support email every day.
3. Fix what you learn, then open signups.
