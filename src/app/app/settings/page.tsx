import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/app/primitives";
import {
  AccountTab,
  BusinessTab,
  IntegrationsTab,
  NotificationsTab,
  ProfileTab,
  SubscriptionTab,
  UsageTab,
  WorkspaceTab,
  type FileRow,
  type GenerationRow,
  type InviteRow,
  type Member,
  type Prefs,
} from "@/components/app/settings-client";
import { PLANS, PLAN_ORDER, type PlanId } from "@/lib/billing/plans";
import { listInvoices, priceIdFor } from "@/lib/billing/stripe";
import { isAiConfigured, isEmailConfigured, isStripeConfigured, isSupabaseConfigured, publicEnv } from "@/lib/env";
import { SETTINGS_TABS } from "@/lib/domain";
import { cn, isPast } from "@/lib/utils";
import { currentPeriodMonth, requireWorkspace, usageThisMonth } from "@/lib/workspace";

export const metadata: Metadata = { title: "Settings" };

export default async function SettingsPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const ctx = await requireWorkspace();
  const { db, workspace, user, subscription, plan, role, business } = ctx;
  const { tab: requested } = await searchParams;
  const tab = SETTINGS_TABS.some(([id]) => id === requested) ? requested! : "profile";
  const profile = await db.one<{ full_name: string; preferences: Prefs }>("profiles", { id: user.id });
  const prefs = profile?.preferences ?? {};

  let panel: React.ReactNode = null;
  switch (tab) {
    case "profile":
      panel = <ProfileTab name={profile?.full_name ?? ""} email={user.email} />;
      break;
    case "business": {
      const files = await db.select<FileRow>("uploaded_files", { where: { workspace_id: workspace.id }, order: [{ column: "created_at", ascending: false }], columns: ["id", "name", "size_bytes", "created_at"] });
      panel = <BusinessTab business={business!} files={files} />;
      break;
    }
    case "workspace": {
      const rows = await db.select<{ user_id: string; role: string }>("workspace_members", { where: { workspace_id: workspace.id } });
      const profiles = await db.select<{ id: string; email: string; full_name: string }>("profiles", { where: { id: rows.map((r) => r.user_id) }, columns: ["id", "email", "full_name"] });
      const members: Member[] = rows.map((r) => {
        const p = profiles.find((x) => x.id === r.user_id);
        return { ...r, email: p?.email ?? "", full_name: p?.full_name ?? "" };
      });
      // Pending invitations are only visible to people who can manage them; RLS returns none otherwise.
      const pending = await db.select<InviteRow & { accepted_at: string | null }>("workspace_invites", { where: { workspace_id: workspace.id, accepted_at: null }, order: [{ column: "created_at", ascending: false }] });
      const invites = pending.filter((i) => !isPast(i.expires_at));
      panel = <WorkspaceTab name={workspace.name} role={role} members={members} invites={invites} seatLimit={PLANS[plan].maxMembers} currentUserId={user.id} emailOn={isEmailConfigured()} />;
      break;
    }
    case "subscription": {
      const invoices = await listInvoices(subscription.stripe_customer_id);
      panel = (
        <SubscriptionTab
          plan={plan}
          status={subscription.status}
          periodEnd={subscription.current_period_end}
          cancelAtPeriodEnd={subscription.cancel_at_period_end}
          hasCustomer={Boolean(subscription.stripe_subscription_id)}
          stripeConfigured={isStripeConfigured()}
          canManage={["owner", "admin"].includes(role)}
          invoices={invoices}
          trialEndsAt={subscription.trial_ends_at}
          paymentFailed={Boolean(subscription.payment_failed_at)}
          isProduction={process.env.NODE_ENV === "production"}
          stripePrices={Object.fromEntries(PLAN_ORDER.map((id) => [id, Boolean(priceIdFor(id))])) as Record<PlanId, boolean>}
        />
      );
      break;
    }
    case "usage": {
      const [usage, costs, generations] = await Promise.all([
        usageThisMonth(workspace.id),
        db.select<{ cost_usd: number }>("ai_generations", { where: { workspace_id: workspace.id, created_at: { gte: currentPeriodMonth() } }, columns: ["cost_usd"] }),
        db.select<GenerationRow>("ai_generations", { where: { workspace_id: workspace.id }, order: [{ column: "created_at", ascending: false }], limit: 15 }),
      ]);
      const grouped = new Map<string, { workflow: string; credits: number; runs: number }>();
      for (const row of usage.rows) {
        const entry = grouped.get(row.workflow) ?? { workflow: row.workflow, credits: 0, runs: 0 };
        entry.credits += row.credits;
        entry.runs += 1;
        grouped.set(row.workflow, entry);
      }
      panel = (
        <UsageTab
          credits={usage.credits}
          allowance={PLANS[plan].creditsPerMonth}
          audits={usage.audits}
          auditAllowance={PLANS[plan].auditsPerMonth}
          byWorkflow={[...grouped.values()].sort((a, b) => b.credits - a.credits)}
          generations={generations}
          aiConfigured={isAiConfigured()}
          costUsd={costs.reduce((sum, row) => sum + Number(row.cost_usd), 0)}
          showCost={["owner", "admin"].includes(role)}
        />
      );
      break;
    }
    case "notifications":
      panel = <NotificationsTab prefs={prefs} emailConfigured={isEmailConfigured()} />;
      break;
    case "integrations": {
      panel = (
        <IntegrationsTab
          services={[
            { name: "Database and auth", on: isSupabaseConfigured, note: isSupabaseConfigured ? "Supabase" : "Local mode: embedded database" },
            { name: "AI", on: isAiConfigured(), note: isAiConfigured() ? "Anthropic Claude" : "Preview output only" },
            { name: "Billing", on: isStripeConfigured(), note: isStripeConfigured() ? "Stripe" : "Development mode" },
            { name: "Email", on: isEmailConfigured(), note: isEmailConfigured() ? "Resend" : "Not sending" },
            { name: "Product analytics", on: Boolean(publicEnv.posthogKey), note: publicEnv.posthogKey ? "PostHog" : "Off" },
            { name: "Error monitoring", on: Boolean(publicEnv.sentryDsn), note: publicEnv.sentryDsn ? "Sentry" : "Off" },
          ]}
        />
      );
      break;
    }
    case "account":
      panel = <AccountTab email={user.email} prefs={prefs} />;
      break;
  }

  return (
    <>
      <PageHeader title="Settings" />
      <div className="grid gap-6 lg:grid-cols-[11rem_minmax(0,1fr)]">
        <nav aria-label="Settings sections" className="lg:sticky lg:top-20 lg:self-start">
          <ul className="flex flex-wrap gap-1 lg:block lg:space-y-px">
            {SETTINGS_TABS.map(([id, label]) => (
              <li key={id}>
                <Link
                  href={`/app/settings?tab=${id}`}
                  aria-current={tab === id ? "page" : undefined}
                  className={cn("block rounded-lg px-2.5 py-1.5 text-[0.8125rem] transition-colors", tab === id ? "bg-secondary font-medium" : "text-muted-foreground hover:text-foreground hover:bg-muted/70")}
                >
                  {label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <div key={tab} className="min-w-0">{panel}</div>
      </div>
    </>
  );
}
