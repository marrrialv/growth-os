import Stripe from "stripe";
import { beforeAll, describe, expect, it } from "vitest";
import { POST } from "@/app/api/billing/webhook/route";
import { PgliteDb, getPglite } from "@/lib/db/pglite";

/** Runs the real webhook handler against embedded Postgres, with events signed the way Stripe signs them. */

process.env.PGLITE_DATA_DIR = "memory://";
process.env.STRIPE_SECRET_KEY = "sk_test_placeholder";
process.env.STRIPE_WEBHOOK_SECRET = "whsec_test_secret";
process.env.STRIPE_PRICE_PRO = "price_pro";

const admin = new PgliteDb(null);
const stripe = new Stripe("sk_test_placeholder");
let workspaceId: string;

function subscriptionEvent(id: string, type: string, price = "price_pro") {
  return {
    id,
    object: "event",
    type,
    data: {
      object: {
        id: "sub_1",
        object: "subscription",
        customer: "cus_1",
        status: "active",
        cancel_at_period_end: false,
        metadata: { workspace_id: workspaceId },
        items: { data: [{ price: { id: price }, current_period_end: 1893456000 }] },
      },
    },
  };
}

function post(body: string, signature?: string) {
  return POST(new Request("http://localhost/api/billing/webhook", {
    method: "POST",
    body,
    headers: signature ? { "stripe-signature": signature } : {},
  }));
}

function signed(event: object) {
  const payload = JSON.stringify(event);
  return post(payload, stripe.webhooks.generateTestHeaderString({ payload, secret: "whsec_test_secret" }));
}

const plan = async () => (await admin.one<{ plan: string; status: string; stripe_subscription_id: string | null }>("subscriptions", { workspace_id: workspaceId }))!;

beforeAll(async () => {
  const pg = await getPglite();
  const { rows } = await pg.query<{ id: string }>("insert into auth.users (email) values ('owner@example.com') returning id");
  workspaceId = await new PgliteDb(null).rpc<string>("create_workspace", { p_name: "Paying Co", p_owner: rows[0].id });
});

describe("Stripe webhook", () => {
  it("rejects a missing or forged signature without changing anything", async () => {
    const event = JSON.stringify(subscriptionEvent("evt_forged", "customer.subscription.updated"));
    expect((await post(event)).status).toBe(400);
    const forged = stripe.webhooks.generateTestHeaderString({ payload: event, secret: "whsec_wrong" });
    expect((await post(event, forged)).status).toBe(400);
    expect((await plan()).plan).toBe("free");
  });

  it("applies a signed subscription update", async () => {
    const response = await signed(subscriptionEvent("evt_1", "customer.subscription.updated"));
    expect(response.status).toBe(200);
    const row = await plan();
    expect(row.plan).toBe("pro");
    expect(row.stripe_subscription_id).toBe("sub_1");
  });

  it("processes a redelivered event only once", async () => {
    await admin.update("subscriptions", { workspace_id: workspaceId }, { plan: "starter" });
    const response = await signed(subscriptionEvent("evt_1", "customer.subscription.updated"));
    expect(await response.json()).toMatchObject({ received: true, duplicate: true });
    expect((await plan()).plan).toBe("starter");
  });

  it("returns to free when the subscription is deleted", async () => {
    const response = await signed(subscriptionEvent("evt_2", "customer.subscription.deleted"));
    expect(response.status).toBe(200);
    const row = await plan();
    expect(row.plan).toBe("free");
    expect(row.stripe_subscription_id).toBeNull();
  });

  it("leaves the plan alone for an unknown price", async () => {
    await signed(subscriptionEvent("evt_3", "customer.subscription.updated", "price_unknown"));
    expect((await plan()).plan).toBe("free");
  });
});
