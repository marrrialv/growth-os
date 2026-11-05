import "server-only";
import { z } from "zod";
import { BusinessSummaryOutput, AuditOutput } from "../schemas";
import { BASE_RULES, previewRec, saveRecommendations, newId } from "../shared";
import { defineWorkflow, WorkflowError } from "../types";
import { factsForPrompt, inspectSite, type SiteFacts } from "@/lib/web/inspect";
import { FetchFailedError, UnsafeUrlError } from "@/lib/web/safe-fetch";
import { PLANS } from "@/lib/billing/plans";
import { usageThisMonth } from "@/lib/workspace";
import { BUSINESS_MODELS } from "@/lib/domain";
import { recordKnowledge } from "@/lib/knowledge";
import { hostnameOf } from "@/lib/utils";

export const businessSummary = defineWorkflow({
  id: "business_summary",
  label: "Business summary",
  module: "intelligence",
  credits: 1,
  feature: null,
  effort: "low",
  maxTokens: 4000,
  scopes: ["profile", "goals", "audit", "metrics", "tasks"],
  stages: ["Reading your business profile", "Writing your summary", "Choosing a next action"],
  input: z.object({}).strict(),
  output: BusinessSummaryOutput,
  system: `${BASE_RULES}

Task: Summarize this business back to its owner so they can see it has been understood, point out what information is missing, and choose the single most useful next action inside Growth OS.
Modules available for next_action: launch (a plain-English roadmap for new businesses), content (what to post and how to make it), intelligence (website audit), marketing, strategist, pricing, retention, conversion, competitors, analytics, planner.
If the owner is new to marketing, the next action is the launch module.
If a website URL exists and no audit has been run, the next action is almost always a website audit.`,
  prompt: () => "Write the summary, your read of their positioning, the known gaps, and the next action.",
  fallback: (_i, _e, { business }) => {
    const model = BUSINESS_MODELS.find((m) => m.id === business.business_model)?.label ?? "business";
    const parts = [
      `${business.name} (${model})`,
      business.target_audience ? `serves ${business.target_audience}` : "",
    ].filter(Boolean);
    const gaps = [
      !business.website_url && "Website URL",
      !business.target_audience && "Target audience",
      !business.products && "Products or services",
      !business.main_goal && "Main goal",
      !business.performance_notes && "Performance information",
    ].filter(Boolean) as string[];
    return {
      summary: `${parts.join(" ")}. ${business.description}`.trim(),
      positioning_read: "Not assessed. An AI provider is needed for this. This text simply restates your profile.",
      known_gaps: gaps,
      next_action: business.marketing_experience === "beginner"
        ? { title: "Build your Launch Path", why: "You don't need to know anything about marketing. It lays out what to do first, step by step, in plain English.", module: "launch" as const }
        : business.website_url
        ? { title: "Run a website audit", why: "It reads your live site and gives every other module real observations to work from.", module: "intelligence" as const }
        : { title: "Create your first growth plan", why: "With no website on file, a short plan is the quickest way to turn your goal into tasks.", module: "planner" as const },
    };
  },
  persist: async (output, _i, _e, env) => {
    await env.db.update("business_profiles", { workspace_id: env.workspaceId }, {
      ai_summary: { summary: output.summary, positioning_read: output.positioning_read, known_gaps: output.known_gaps, is_fallback: env.isFallback },
      next_action: output.next_action,
    });
    return {};
  },
});

/** Facts we can check without any AI. These power the preview report and are real regardless of provider. */
function ruleBasedAudit(site: SiteFacts, business: { name: string; business_model: string }) {
  const h = site.home;
  const source = h.url;
  const verified = [
    { area: "Page title", observation: h.title || "No title tag found.", source },
    { area: "Meta description", observation: h.metaDescription || "No meta description found.", source },
    { area: "Main headline", observation: h.h1.length ? h.h1.join(" | ") : "No H1 heading found.", source },
    { area: "Calls to action", observation: h.ctas.length ? h.ctas.join(", ") : "No clear calls to action detected in links or buttons.", source },
    { area: "Navigation", observation: h.nav.length ? h.nav.join(", ") : "No navigation links detected.", source },
    { area: "Trust signals", observation: h.trustSignals.length ? h.trustSignals.join("; ") : "No common trust language detected in page text.", source },
    {
      area: "Pricing",
      observation: h.pricingMentions.length || site.extraPages.some((p) => p.pricingMentions.length)
        ? `Prices visible: ${[...h.pricingMentions, ...site.extraPages.flatMap((p) => p.pricingMentions)].slice(0, 8).join(", ")}`
        : h.pricingPageUrl ? `Pricing page linked at ${h.pricingPageUrl}, no prices detected.` : "No pricing information detected.",
      source: h.pricingPageUrl || source,
    },
    { area: "Content", observation: `About ${h.wordCount} words and ${h.imageCount} images on the homepage.`, source },
  ];
  const seo: { check: string; status: "pass" | "issue" | "unknown"; detail: string }[] = [
    { check: "Title tag", status: h.title ? "pass" : "issue", detail: h.title ? `${h.title.length} characters` : "Missing" },
    { check: "Meta description", status: h.metaDescription ? "pass" : "issue", detail: h.metaDescription ? `${h.metaDescription.length} characters` : "Missing" },
    { check: "Single H1", status: h.h1.length === 1 ? "pass" : "issue", detail: `${h.h1.length} H1 headings found` },
    { check: "Mobile viewport", status: h.hasViewportMeta ? "pass" : "issue", detail: h.hasViewportMeta ? "Viewport tag present" : "No viewport tag" },
    { check: "Open Graph tags", status: h.hasOpenGraph ? "pass" : "issue", detail: h.hasOpenGraph ? "Present" : "Missing, so shared links may look bare" },
    { check: "Structured data", status: h.hasStructuredData ? "pass" : "issue", detail: h.hasStructuredData ? "JSON-LD found" : "No JSON-LD found" },
    { check: "Image alt text", status: h.imagesMissingAlt === 0 ? "pass" : "issue", detail: `${h.imagesMissingAlt} of ${h.imageCount} images missing alt text` },
    { check: "Indexable", status: h.noindex ? "issue" : "pass", detail: h.noindex ? "Page is marked noindex" : "No noindex tag" },
  ];
  const f = (statement: string) => ({ statement, evidence: "verified" as const, source });
  const weaknesses = [
    !h.h1.length && f("The homepage has no H1 heading, so the main message isn't marked up."),
    !h.metaDescription && f("There's no meta description, so search engines will choose the snippet themselves."),
    !h.ctas.length && f("No obvious call to action was detected on the homepage."),
    !h.trustSignals.length && f("No common trust language was detected in the page text."),
    !h.pricingMentions.length && !h.pricingPageUrl && f("Pricing isn't visible or linked from the homepage."),
    h.imagesMissingAlt > 0 && f(`${h.imagesMissingAlt} images are missing alt text.`),
  ].filter(Boolean) as ReturnType<typeof f>[];
  const strengths = [
    h.h1.length === 1 && f(`The page has one clear H1: "${h.h1[0]}".`),
    h.ctas.length > 0 && f(`Calls to action are present: ${h.ctas.slice(0, 4).join(", ")}.`),
    h.trustSignals.length > 0 && f(`Trust language is present: ${h.trustSignals.join("; ")}.`),
    h.hasViewportMeta && f("The page declares a mobile viewport."),
  ].filter(Boolean) as ReturnType<typeof f>[];
  return { verified, seo, weaknesses, strengths, business };
}

function categoryForArea(area: string) {
  const a = area.toLowerCase();
  if (a.includes("pric")) return "pricing" as const;
  if (a.includes("audience")) return "audience" as const;
  if (a.includes("product")) return "products" as const;
  if (a.includes("headline") || a.includes("position") || a.includes("value")) return "positioning" as const;
  if (a.includes("action") || a.includes("trust") || a.includes("navigation")) return "funnel" as const;
  return "other" as const;
}

export const websiteAudit = defineWorkflow<{ url: string }, z.infer<typeof AuditOutput>, SiteFacts>({
  id: "website_audit",
  label: "Website audit",
  module: "intelligence",
  credits: 5,
  feature: "audits",
  effort: "high",
  maxTokens: 24000,
  scopes: ["profile", "goals", "knowledge", "competitors", "metrics"],
  stages: ["Checking the URL is safe to read", "Reading your public pages", "Extracting messaging, CTAs and SEO basics", "Analyzing positioning and opportunities", "Saving the report"],
  input: z.object({ url: z.string().trim().min(3).max(2000) }),
  output: AuditOutput,
  system: `${BASE_RULES}

Task: Audit this business's website. You're given data extracted from its public pages, and business context from the owner.
- verified_observations may only contain things present in <website_data>. Quote or closely paraphrase, and cite the page.
- Anything about customers, traffic, conversion or revenue that isn't in the supplied data is an assumption or hypothesis. Label it so.
- You only saw the extracted pages, not the whole site. Don't claim something is absent from the site, only that it wasn't found on the pages read.
- Compare what the owner says about their business to what the site says, and report mismatches in messaging_inconsistencies with a real example.
- Cover positioning, value proposition, products, audience signals, homepage messaging, page structure, CTAs, navigation, trust signals, content structure, pricing visibility, conversion opportunities and SEO basics.
- recommendations are the 3 to 6 next steps that matter most, in priority order, each tied to a module that can help.`,
  prepare: async (input, env) => {
    const usage = await usageThisMonth(env.workspaceId);
    const limit = PLANS[env.plan].auditsPerMonth;
    if (usage.audits >= limit) {
      throw new WorkflowError(`You've used all ${limit} audits on the ${PLANS[env.plan].name} plan this month.`, "credit_limit");
    }
    try {
      return await inspectSite(input.url);
    } catch (error) {
      if (error instanceof UnsafeUrlError || error instanceof FetchFailedError) throw new WorkflowError(error.message, "fetch");
      throw new WorkflowError("We couldn't read that website. No credits were used.", "fetch");
    }
  },
  prompt: (input, site) => `Audit ${input.url}.\n\n${factsForPrompt(site)}`,
  fallback: (input, site, { business }) => {
    const rules = ruleBasedAudit(site, business);
    return {
      executive_summary: `Automated checks of ${hostnameOf(site.home.url)} found ${rules.weaknesses.length} issue${rules.weaknesses.length === 1 ? "" : "s"} and ${rules.strengths.length} positive signal${rules.strengths.length === 1 ? "" : "s"}. These come from reading the page directly. No AI analysis of positioning or messaging was performed, because no AI provider is configured.`,
      business_understanding: {
        positioning: site.home.h1[0] ? `The homepage leads with: "${site.home.h1[0]}".` : "Not determined.",
        value_proposition: site.home.metaDescription || "Not determined.",
        products_services: business.products ? `From your profile: ${business.products}` : "Not determined.",
        target_audience_signals: business.target_audience ? `From your profile: ${business.target_audience}` : "Not determined.",
      },
      verified_observations: rules.verified,
      assumptions: [{ statement: "Only the pages listed were read. Other pages may contain what wasn't found here.", evidence: "assumption" as const, source: "" }],
      strengths: rules.strengths,
      weaknesses: rules.weaknesses,
      opportunities: [],
      improvement_areas: rules.weaknesses.slice(0, 3),
      messaging_inconsistencies: [],
      seo_basics: rules.seo,
      recommendations: rules.weaknesses.slice(0, 3).map((w, i) => ({
        ...previewRec(`Fix: ${w.statement.split(",")[0].replace(/\.$/, "")}`, w.statement, "conversion", business, i === 0 ? "high" : "medium"),
        why: `This was observed directly on ${hostnameOf(site.home.url)}.`,
      })),
    };
  },
  eventPayload: (output) => ({ issues: output.weaknesses.length, title: `${output.weaknesses.length} issues found` }),
  persist: async (output, input, site, env) => {
    const id = newId();
    const recommendations = await saveRecommendations(output.recommendations, { module: "intelligence", id }, env);
    const report = { ...output, recommendations };
    await env.db.insert("audits", {
      id,
      workspace_id: env.workspaceId,
      created_by: env.userId,
      generation_id: env.generationId,
      url: site.home.url,
      title: site.home.title || hostnameOf(site.home.url),
      page_data: site,
      report,
      is_fallback: env.isFallback,
    });
    await recordKnowledge(env.db, env.workspaceId, [
      ...output.verified_observations.slice(0, 20).map((o) => ({
        category: categoryForArea(o.area),
        statement: `${o.area}: ${o.observation}`,
        evidence: "verified" as const,
        confidence: "high" as const,
        sourceType: "website" as const,
        sourceLabel: `Website audit of ${hostnameOf(site.home.url)}`,
        sourceRef: o.source || site.home.url,
        dedupeKey: `audit:${hostnameOf(site.home.url)}:${o.area.toLowerCase()}`,
      })),
      ...output.opportunities.slice(0, 8).map((o) => ({
        category: "funnel" as const,
        statement: o.statement,
        evidence: (o.evidence === "verified" ? "observed" : "hypothesis") as "observed" | "hypothesis",
        confidence: "medium" as const,
        sourceType: "audit" as const,
        sourceLabel: `Website audit of ${hostnameOf(site.home.url)}`,
      })),
    ], env.userId);
    return {
      id,
      href: `/app/intelligence?audit=${id}`,
      output: report,
      notify: { title: "Website audit ready", body: hostnameOf(site.home.url) },
    };
  },
});
