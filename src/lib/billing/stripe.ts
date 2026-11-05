import "server-only";
import Stripe from "stripe";
import { getAdminDb } from "@/lib/db";
import { serverEnv } from "@/lib/env";
import { PLANS, PLAN_ORDER, type PlanId } from "./plans";

let client: Stripe | null = null;

export function getStripe() {
  const key = serverEnv().stripeSecretKey;
  if (!key) throw new Error("Stripe is not configured.");
  client ??= new Stripe(key);
  return client;
}

export function priceIdFor(plan: PlanId) {
  const envName = PLANS[plan].stripePriceEnv;
  return envName ? process.env[envName] || null : null;
}

/** Recent invoices for the billing page. Failing to reach Stripe shouldn't break the page. */
export async function listInvoices(customer: string | null) {
  if (!customer || !serverEnv().stripeSecretKey) return [];
  try {
    const { data } = await getStripe().invoices.list({ customer, limit: 12 });
    return data.map((inv) => ({
      id: inv.id ?? String(inv.created),
      date: new Date(inv.created * 1000).toISOString(),
      amount: new Intl.NumberFormat("en-US", { style: "currency", currency: inv.currency }).format(inv.amount_due / 100),
      status: inv.status ?? "unknown",
      url: inv.hosted_invoice_url ?? null,
    }));
  } catch (error) {
    console.error("Could not list invoices:", (error as Error).message);
    return [];
  }
}

function planForPrice(priceId: string | undefined): PlanId | null {
  if (!priceId) return null;
  return PLAN_ORDER.find((id) => priceIdFor(id) === priceId) ?? null;
}

async function applySubscription(subscription: Stripe.Subscription, workspaceHint?: string | null) {
  const admin = getAdminDb();
  const item = subscription.items.data[0];
  const customer = typeof subscription.customer === "string" ? subscription.customer : subscription.customer.id;
  const plan = planForPrice(item?.price.id);
  const fields = {
    status: subscription.status,
    stripe_customer_id: customer,
    stripe_subscription_id: subscription.id,
    current_period_end: item?.current_period_end ? new Date(item.current_period_end * 1000).toISOString() : null,
    cancel_at_period_end: subscription.cancel_at_period_end,
    trial_ends_at: subscription.trial_end ? new Date(subscription.trial_end * 1000).toISOString() : null,
    ...(subscription.status === "active" || subscription.status === "trialing" ? { payment_failed_at: null } : {}),
    ...(plan ? { plan } : {}),
  };
  const workspaceId = workspaceHint ?? subscription.metadata.workspace_id;
  if (workspaceId) {
    await admin.update("subscriptions", { workspace_id: workspaceId }, fields);
  } else {
    await admin.update("subscriptions", { stripe_customer_id: customer }, fields);
  }
}

async function handleEvent(event: Stripe.Event) {
  switch (event.type) {
    case "checkout.session.completed": {
      const session = event.data.object;
      if (session.mode === "subscription" && typeof session.subscription === "string") {
        const subscription = await getStripe().subscriptions.retrieve(session.subscription);
        await applySubscription(subscription, session.metadata?.workspace_id);
      }
      break;
    }
    case "customer.subscription.created":
    case "customer.subscription.updated":
      await applySubscription(event.data.object);
      break;
    case "customer.subscription.deleted": {
      const subscription = event.data.object;
      await getAdminDb().update("subscriptions", { stripe_subscription_id: subscription.id }, {
        plan: "free",
        status: "active",
        stripe_subscription_id: null,
        current_period_end: null,
        cancel_at_period_end: false,
        trial_ends_at: null,
        payment_failed_at: null,
      });
      break;
    }
    case "invoice.payment_failed": {
      const invoice = event.data.object;
      const customer = typeof invoice.customer === "string" ? invoice.customer : invoice.customer?.id;
      if (!customer) break;
      const admin = getAdminDb();
      const rows = await admin.update<{ workspace_id: string }>("subscriptions", { stripe_customer_id: customer }, { payment_failed_at: new Date().toISOString() });
      for (const row of rows) {
        await admin.insert("notifications", { workspace_id: row.workspace_id, kind: "billing", title: "A payment failed", body: "Update your payment method to keep your plan.", href: "/app/settings?tab=subscription" });
      }
      break;
    }
    case "invoice.paid": {
      const invoice = event.data.object;
      const customer = typeof invoice.customer === "string" ? invoice.customer : invoice.customer?.id;
      if (customer) await getAdminDb().update("subscriptions", { stripe_customer_id: customer }, { payment_failed_at: null });
      break;
    }
    default:
      break;
  }
}

/**
 * Idempotent: the event id is claimed first, so a redelivered event is skipped. If
 * processing fails, the claim is released, so Stripe's retry can complete it.
 */
export async function processStripeEvent(event: Stripe.Event) {
  const admin = getAdminDb();
  const claimed = await admin.insertIfAbsent("stripe_events", { id: event.id, type: event.type }, "id");
  if (!claimed.length) return { duplicate: true };
  try {
    await handleEvent(event);
    return { duplicate: false };
  } catch (error) {
    await admin.remove("stripe_events", { id: event.id });
    throw error;
  }
}
