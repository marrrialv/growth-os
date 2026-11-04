import { NextResponse } from "next/server";
import type Stripe from "stripe";
import * as Sentry from "@sentry/nextjs";
import { getStripe, processStripeEvent } from "@/lib/billing/stripe";
import { serverEnv } from "@/lib/env";

export async function POST(request: Request) {
  const secret = serverEnv().stripeWebhookSecret;
  if (!secret || !serverEnv().stripeSecretKey) {
    return NextResponse.json({ error: "Stripe webhooks are not configured." }, { status: 503 });
  }
  const signature = request.headers.get("stripe-signature");
  if (!signature) return NextResponse.json({ error: "Missing signature." }, { status: 400 });

  let event: Stripe.Event;
  try {
    // The signature covers the exact raw bytes, so the body must not be parsed first.
    event = getStripe().webhooks.constructEvent(await request.text(), signature, secret);
  } catch {
    return NextResponse.json({ error: "Invalid signature." }, { status: 400 });
  }

  try {
    const result = await processStripeEvent(event);
    return NextResponse.json({ received: true, duplicate: result.duplicate });
  } catch (error) {
    console.error("Stripe webhook failed:", error);
    Sentry.captureException(error);
    return NextResponse.json({ error: "Processing failed." }, { status: 500 });
  }
}
