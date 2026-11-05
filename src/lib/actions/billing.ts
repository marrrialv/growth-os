"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { PLANS, type PlanId } from "@/lib/billing/plans";
import { getStripe, priceIdFor } from "@/lib/billing/stripe";
import { getAdminDb } from "@/lib/db";
import { isStripeConfigured, publicEnv } from "@/lib/env";
import { ActionError, workspaceForAction } from "@/lib/workspace";
import { type ActionResult, safely } from "./result";

const PlanInput = z.enum(["free", "starter", "pro", "agency"]);

function assertManager(role: string) {
  if (role !== "owner" && role !== "admin") throw new ActionError("Only owners and admins can manage billing.");
}

export async function startCheckout(plan: string): Promise<ActionResult<{ url: string }>> {
  return safely(async () => {
    const ctx = await workspaceForAction();
    assertManager(ctx.role);
    const target = PlanInput.parse(plan) as PlanId;
    if (!isStripeConfigured()) throw new ActionError("Stripe isn't configured on this server.");
    const price = priceIdFor(target);
    if (!price) throw new ActionError(`No Stripe price is configured for ${PLANS[target].name}.`);
    const stripe = getStripe();

    let customer = ctx.subscription.stripe_customer_id;
    if (!customer) {
      const created = await stripe.customers.create({
        email: ctx.user.email,
        name: ctx.workspace.name,
        metadata: { workspace_id: ctx.workspace.id },
      });
      customer = created.id;
      await getAdminDb().update("subscriptions", { workspace_id: ctx.workspace.id }, { stripe_customer_id: customer });
    }
    const session = await stripe.checkout.sessions.create({
      mode: "subscription",
      customer,
      line_items: [{ price, quantity: 1 }],
      success_url: `${publicEnv.appUrl}/app/settings?tab=subscription&checkout=success`,
      cancel_url: `${publicEnv.appUrl}/app/settings?tab=subscription`,
      metadata: { workspace_id: ctx.workspace.id },
      // A trial is offered once per workspace. A workspace that has already had a subscription pays from day one.
      subscription_data: { metadata: { workspace_id: ctx.workspace.id }, ...(PLANS[target].trialDays && !ctx.subscription.trial_ends_at && !ctx.subscription.stripe_subscription_id ? { trial_period_days: PLANS[target].trialDays } : {}) },
    });
    if (!session.url) throw new ActionError("Stripe didn't return a checkout link. Please try again.");
    return { url: session.url };
  });
}

export async function openBillingPortal(): Promise<ActionResult<{ url: string }>> {
  return safely(async () => {
    const ctx = await workspaceForAction();
    assertManager(ctx.role);
    if (!isStripeConfigured()) throw new ActionError("Stripe isn't configured on this server.");
    if (!ctx.subscription.stripe_customer_id) throw new ActionError("There's no billing account for this workspace yet.");
    const session = await getStripe().billingPortal.sessions.create({
      customer: ctx.subscription.stripe_customer_id,
      return_url: `${publicEnv.appUrl}/app/settings?tab=subscription`,
    });
    return { url: session.url };
  });
}

/** Development mode only: changes the plan without payment, so gated features can be tried locally. */
export async function devSetPlan(plan: string): Promise<ActionResult> {
  return safely(async () => {
    if (isStripeConfigured() || process.env.NODE_ENV === "production") {
      throw new ActionError("Plan switching is only available in development mode.");
    }
    const ctx = await workspaceForAction();
    assertManager(ctx.role);
    await getAdminDb().update("subscriptions", { workspace_id: ctx.workspace.id }, { plan: PlanInput.parse(plan), status: "active" });
    revalidatePath("/app", "layout");
    return undefined;
  });
}
