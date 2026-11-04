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
      });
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
