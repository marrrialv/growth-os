/**
 * Central environment access. Everything without a NEXT_PUBLIC_ prefix is only
 * ever available on the server; never import server values into client components.
 */

export const publicEnv = {
  appUrl: process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000",
  supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL || "",
  supabaseAnonKey: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "",
  posthogKey: process.env.NEXT_PUBLIC_POSTHOG_KEY || "",
  posthogHost: process.env.NEXT_PUBLIC_POSTHOG_HOST || "https://us.i.posthog.com",
  sentryDsn: process.env.NEXT_PUBLIC_SENTRY_DSN || "",
};

export const isSupabaseConfigured = Boolean(publicEnv.supabaseUrl && publicEnv.supabaseAnonKey);

export function serverEnv() {
  return {
    supabaseServiceRoleKey: process.env.SUPABASE_SERVICE_ROLE_KEY || "",
    anthropicApiKey: process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN || "",
    aiModel: process.env.AI_MODEL || "claude-opus-5-5",
    stripeSecretKey: process.env.STRIPE_SECRET_KEY || "",
    stripeWebhookSecret: process.env.STRIPE_WEBHOOK_SECRET || "",
    resendApiKey: process.env.RESEND_API_KEY || "",
    emailFrom: process.env.EMAIL_FROM || "Growth OS <onboarding@resend.dev>",
    localAuthSecret: process.env.LOCAL_AUTH_SECRET || "",
    enablePlaywright: process.env.ENABLE_PLAYWRIGHT_RENDERING === "true",
    allowLocalMode: process.env.ALLOW_LOCAL_MODE === "true",
  };
}

export const isAiConfigured = () => Boolean(serverEnv().anthropicApiKey);
export const isStripeConfigured = () => Boolean(serverEnv().stripeSecretKey);
export const isEmailConfigured = () => Boolean(serverEnv().resendApiKey);

/** Local mode (embedded Postgres + local auth) is a development convenience and never runs in production by accident. */
export function assertLocalModeAllowed() {
  if (process.env.NODE_ENV === "production" && !serverEnv().allowLocalMode) {
    throw new Error(
      "Supabase is not configured. Set NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY and SUPABASE_SERVICE_ROLE_KEY. Local mode is disabled in production.",
    );
  }
}
