/**
 * Business details used by the legal and support pages. They come from settings rather than
 * being written into the pages, and anything missing stays visibly bracketed, so a blank can't
 * pass for a real answer. `npm run launch:check` reports what's still missing.
 */

const value = (setting: string | undefined, fallback: string) => setting?.trim() || fallback;

export const LEGAL = {
  company: value(process.env.NEXT_PUBLIC_LEGAL_NAME, "[your company name]"),
  address: value(process.env.NEXT_PUBLIC_LEGAL_ADDRESS, "[your business address]"),
  jurisdiction: value(process.env.NEXT_PUBLIC_LEGAL_JURISDICTION, "[your country or state]"),
  refunds: value(process.env.NEXT_PUBLIC_REFUND_POLICY, "[your refund policy]"),
  supportEmail: process.env.NEXT_PUBLIC_SUPPORT_EMAIL?.trim() || null,
  /** Set only after a lawyer has reviewed these pages. Until then, they show a draft notice. */
  reviewed: process.env.NEXT_PUBLIC_LEGAL_REVIEWED === "true",
  /** Change when the terms change, so acceptance records show which version someone agreed to. */
  termsVersion: "2026-11-05",
  updated: "November 5, 2026",
};

export const analyticsEnabled = Boolean(process.env.NEXT_PUBLIC_POSTHOG_KEY);

/** One way of saying how to reach a person, for error messages. */
export const contactLine = () => (LEGAL.supportEmail ? `Please email ${LEGAL.supportEmail}.` : "Please contact support.");
