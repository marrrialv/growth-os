import "server-only";
import { z } from "zod";
import { CONVERSION_MODES, PRICING_MODES, RETENTION_MODES, type StudioMode } from "../catalog";
import { ConversionOutput, PricingOutput, RetentionOutput } from "../schemas";
import { BASE_RULES, describe, previewRec, saveAsset, saveRecommendations, newId } from "../shared";
import { defineWorkflow, WorkflowError } from "../types";
import { factsForPrompt, inspectSite, type SiteFacts } from "@/lib/web/inspect";
import { FetchFailedError, UnsafeUrlError } from "@/lib/web/safe-fetch";

const modeInput = (modes: StudioMode[]) =>
  z.object({
    mode: z.string().refine((id) => modes.some((m) => m.id === id), "Unknown mode"),
    details: z.string().trim().max(6000).default(""),
    url: z.string().trim().max(2000).default(""),
  });
type ModeInput = z.infer<ReturnType<typeof modeInput>>;

const modeLabel = (modes: StudioMode[], id: string) => modes.find((m) => m.id === id)!;

async function readOptionalPage(url: string): Promise<SiteFacts | null> {
  if (!url) return null;
  try {
    return await inspectSite(url);
  } catch (error) {
    if (error instanceof UnsafeUrlError || error instanceof FetchFailedError) throw new WorkflowError(error.message, "fetch");
    throw new WorkflowError("We couldn't read that page. No credits were used.", "fetch");
  }
}

const buildPrompt = (modes: StudioMode[]) => (input: ModeInput, site: SiteFacts | null) =>
  [
    `Requested: ${modeLabel(modes, input.mode).instruction}`,
    input.details && `Details from the owner:\n${input.details}`,
    site && factsForPrompt(site),
    "Only fill the output sections relevant to this request. Leave the others as empty arrays.",
  ].filter(Boolean).join("\n\n");

const persister = <O extends { recommendations: z.infer<typeof PricingOutput>["recommendations"] }>(module: "pricing" | "retention" | "conversion", modes: StudioMode[]) =>
  async (output: O, input: ModeInput, _extra: SiteFacts | null, env: Parameters<typeof saveRecommendations>[2]) => {
    const id = newId();
    const recommendations = await saveRecommendations(output.recommendations, { module, id }, env);
    const content = { ...output, recommendations };
    await saveAsset(env.db, env, {
      id,
      module,
      asset_type: input.mode,
      title: `${modeLabel(modes, input.mode).label}`,
      content,
      inputs: input,
    });
    return { id, href: `/app/${module}?asset=${id}`, output: content };
  };

export const pricingAdvisor = defineWorkflow<ModeInput, z.infer<typeof PricingOutput>, SiteFacts | null>({
  id: "pricing_advisor",
  label: "Pricing advisor",
  module: "pricing",
  credits: 3,
  feature: "pricing",
  effort: "high",
  maxTokens: 16000,
  scopes: ["profile", "knowledge", "decisions", "goals", "audit", "competitors", "metrics", "documents"],
  stages: ["Loading your offer and any data", "Reading your pricing page", "Working through the options", "Saving"],
  input: modeInput(PRICING_MODES),
  output: PricingOutput,
  system: `${BASE_RULES}

Task: Advise on pricing and monetization, adapted to the business model (seats and usage for SaaS, AOV and bundles for stores, productized tiers for agencies and consultants, ladders for creators and digital products).
- The distinction between data_backed and general_guidance is essential. A conclusion goes in data_backed only if supplied metrics, customer information or the website directly support it, and it must cite that source.
- Don't invent competitor prices or market benchmarks. price_guidance should explain the logic and give a range only when you can justify it from supplied information; otherwise describe how to test for it.`,
  prepare: (input) => readOptionalPage(input.url),
  prompt: buildPrompt(PRICING_MODES),
  fallback: (input, site, { business }) => {
    const b = describe(business);
    const prices = site ? [...site.home.pricingMentions, ...site.extraPages.flatMap((p) => p.pricingMentions)] : [];
    return {
      assessment: "This is general template guidance, not an analysis of your business. Add an API key for tailored advice.",
      data_backed: prices.length
        ? [{ statement: `Prices found on your site: ${prices.slice(0, 8).join(", ")}.`, evidence: "verified" as const, source: site!.home.url }]
        : [],
      general_guidance: [
        "Price against the value of the outcome, not your costs.",
        `Decide what you most want ${b.audience} to choose, and make that option the obvious one.`,
        "Change one pricing variable at a time so you can read the result.",
      ],
      weaknesses: [],
      tiers: [],
      packaging_options: [],
      upsells: [],
      page_messaging: [],
      recommendations: [previewRec("Write down your current pricing logic", "Note what each price is based on and who it's for.", "pricing", business)],
    };
  },
  persist: persister("pricing", PRICING_MODES),
});

export const retentionOptimizer = defineWorkflow<ModeInput, z.infer<typeof RetentionOutput>, SiteFacts | null>({
  id: "retention_optimizer",
  label: "Onboarding & retention",
  module: "retention",
  credits: 3,
  feature: "retention",
  effort: "medium",
  maxTokens: 16000,
  scopes: ["profile", "knowledge", "brand", "goals", "audit", "metrics", "documents"],
  stages: ["Loading your customer context", "Reviewing the experience", "Writing recommendations", "Saving"],
  input: modeInput(RETENTION_MODES),
  output: RetentionOutput,
  system: `${BASE_RULES}

Task: Improve customer onboarding and retention, adapted to the model: activation and churn for SaaS; repeat purchase and post-purchase flows for stores; client kickoff and renewals for services and agencies; community and return visits for creators; completion and next purchase for digital products.
- churn_risks need evidence. Mark a risk "verified" or "reported" only if supplied data shows it. Without data, say what to measure and use "hypothesis".
- Emails must be complete and ready to send, with [placeholders] for anything you weren't told.`,
  prepare: (input) => readOptionalPage(input.url),
  prompt: buildPrompt(RETENTION_MODES),
  fallback: (_input, _site, { business }) => {
    const b = describe(business);
    return {
      summary: "This is a template, not an analysis. Add an API key for recommendations based on your flow.",
      friction_points: [],
      emails: [
        {
          timing: "Immediately after purchase or signup",
          subject: `Welcome to ${b.name}: here's your first step`,
          preview: "One thing to do today",
          body: `Hi [first name],\n\nThanks for choosing ${b.name}. The best first step is [the single action that delivers value first].\n\n[One sentence on what they'll get from it.]\n\nReply to this email if you get stuck.\n\n[Your name]`,
          goal: "Get to first value quickly",
        },
      ],
      campaigns: [],
      churn_risks: [],
      recommendations: [previewRec("Define your activation moment", "Write down the one action that signals a customer has got value.", "retention", business, "high")],
    };
  },
  persist: persister("retention", RETENTION_MODES),
});

export const conversionStudio = defineWorkflow<ModeInput, z.infer<typeof ConversionOutput>, SiteFacts | null>({
  id: "conversion_studio",
  label: "Conversion Studio",
  module: "conversion",
  credits: 3,
  feature: "conversion",
  effort: "medium",
  maxTokens: 16000,
  scopes: ["profile", "knowledge", "brand", "experiments", "goals", "audit", "metrics"],
  stages: ["Loading your positioning", "Reading the page", "Rewriting and structuring", "Saving"],
  input: modeInput(CONVERSION_MODES),
  output: ConversionOutput,
  system: `${BASE_RULES}

Task: Improve landing-page conversion. Output copy that is specific and ready to paste.
- If page data is supplied, friction findings must cite what's actually on the page. Without page data, label them assumptions.
- Trust signals: only suggest proof the business could really have. Never write fabricated testimonials, numbers or logos; use [placeholders].
- A/B tests need a falsifiable hypothesis and one primary metric. Don't promise lifts.
- page_structure works as a wireframe: each section gets its job, a headline, body and CTA.`,
  prepare: (input) => readOptionalPage(input.url),
  prompt: buildPrompt(CONVERSION_MODES),
  fallback: (input, site, { business }) => {
    const b = describe(business);
    return {
      summary: site
        ? `Read ${site.home.url}. The current main headline is "${site.home.h1[0] ?? "not found"}". Template structure below; add an API key for a rewrite.`
        : "This is a standard landing-page template built from your profile. Add an API key for tailored copy.",
      friction: site
        ? [
            ...(site.home.h1.length ? [] : [{ statement: "No H1 headline found on the page.", evidence: "verified" as const, source: site.home.url }]),
            ...(site.home.ctas.length ? [] : [{ statement: "No clear call to action detected.", evidence: "verified" as const, source: site.home.url }]),
            ...(site.home.trustSignals.length ? [] : [{ statement: "No common trust language detected.", evidence: "verified" as const, source: site.home.url }]),
          ]
        : [],
      headlines: [],
      ctas: [],
      value_propositions: [],
      alternative_messaging: [],
      page_structure: [
        { section: "Hero", purpose: "Say who it's for and what they get", headline: `[Outcome ${b.audience} wants], without [main obstacle]`, body: `${b.offer}`, cta: "[Primary action]" },
        { section: "Problem", purpose: "Show you understand the situation", headline: "[The problem in their words]", body: "[2 or 3 specifics]", cta: "" },
        { section: "How it works", purpose: "Make it feel achievable", headline: "[Three simple steps]", body: "[Step 1, step 2, step 3]", cta: "[Primary action]" },
        { section: "Proof", purpose: "Reduce risk", headline: "[Real proof you can show]", body: "[customer quote], [real result]", cta: "" },
        { section: "Close", purpose: "Ask again", headline: "[Restate the outcome]", body: "[Answer the top objection]", cta: "[Primary action]" },
      ],
      ab_tests: [],
      trust_signals: [],
      recommendations: [previewRec(`Rewrite the hero for ${b.audience}`, "Fill in the hero template using your customers' own words.", "conversion", business, "high")],
    };
  },
  persist: persister("conversion", CONVERSION_MODES),
});
