import "server-only";
import { z } from "zod";
import { AnalyticsOutput, CompetitorCompareOutput, CompetitorOutput, PlanOutput, StrategistOutput } from "../schemas";
import { BASE_RULES, describe, newId, saveAsset, saveRecommendations } from "../shared";
import { defineWorkflow, WorkflowError } from "../types";
import type { Competitor } from "@/lib/domain";
import { PLANS, planHasFeature } from "@/lib/billing/plans";
import { addDays, hostnameOf, isoDate, truncate } from "@/lib/utils";
import { recordCompetitorSnapshot } from "@/lib/competitors";
import { factsForPrompt, inspectSite, type SiteFacts } from "@/lib/web/inspect";
import { FetchFailedError, UnsafeUrlError } from "@/lib/web/safe-fetch";

// Growth Strategist ------------------------------------------------------------

type HistoryRow = { role: "user" | "assistant"; content: string };

export const strategistChat = defineWorkflow<
  { threadId: string | null; message: string },
  z.infer<typeof StrategistOutput>,
  { threadId: string; history: HistoryRow[] }
>({
  id: "strategist_chat",
  label: "Growth Strategist",
  module: "strategist",
  credits: 2,
  feature: "strategist",
  effort: "high",
  maxTokens: 16000,
  scopes: ["profile", "knowledge", "decisions", "goals", "audit", "competitors", "marketing", "recommendations", "experiments", "metrics", "plan", "tasks", "documents"],
  stages: ["Reviewing your audits, goals and metrics", "Thinking through the trade-offs", "Writing recommendations"],
  input: z.object({ threadId: z.string().uuid().nullable().default(null), message: z.string().trim().min(2).max(4000) }),
  output: StrategistOutput,
  system: `${BASE_RULES}

Task: You're this business's growth strategist. Answer the question using the context you've been given, as a senior operator would: take a position, explain the trade-offs, and say what you'd do first.
- Reference their real audits, goals, metrics, plans and tasks where relevant, and list what you drew on in sources_used.
- Every substantial recommendation goes in recommendations, with what to do, why it matters, expected benefit, implementation steps, priority, assumptions and how to measure success. A simple question may need none.
- If the data doesn't support an answer, say what's missing and how to get it.
- related_module is the Growth OS module that would help carry it out.`,
  prepare: async (input, env) => {
    let threadId = input.threadId;
    let history: HistoryRow[] = [];
    if (threadId) {
      const thread = await env.db.one("strategist_threads", { id: threadId, workspace_id: env.workspaceId });
      if (!thread) throw new WorkflowError("That conversation wasn't found.", "invalid_input");
      const rows = await env.db.select<HistoryRow & { created_at: string }>("strategist_messages", {
        where: { thread_id: threadId },
        order: [{ column: "created_at", ascending: false }],
        limit: 12,
      });
      history = rows.reverse().map((r) => ({ role: r.role, content: r.content }));
    } else {
      const [thread] = await env.db.insert<{ id: string }>("strategist_threads", {
        workspace_id: env.workspaceId,
        created_by: env.userId,
        title: truncate(input.message, 70),
      });
      threadId = thread.id;
    }
    await env.db.insert("strategist_messages", {
      workspace_id: env.workspaceId,
      thread_id: threadId,
      role: "user",
      content: input.message,
    });
    return { threadId, history };
  },
  prompt: (input, extra) => {
    const earlier = extra.history.map((m) => `${m.role === "user" ? "Owner" : "You"}: ${truncate(m.content, 1500)}`).join("\n\n");
    return earlier ? `Earlier in this conversation:\n${earlier}\n\nNew question: ${input.message}` : input.message;
  },
  fallback: (input) => ({
    answer: `No AI provider is configured, so this question wasn't analyzed: "${truncate(input.message, 160)}".\n\nAdd ANTHROPIC_API_KEY and ask again. The answer will draw on your saved profile, audits, metrics and plans.`,
    recommendations: [],
    assumptions: [],
    sources_used: [],
    follow_up_questions: ["Where is the biggest bottleneck in my funnel?", "What should I focus on for the next 30 days?"],
  }),
  persist: async (output, _input, extra, env) => {
    const recommendations = await saveRecommendations(output.recommendations, { module: "strategist", id: extra.threadId }, env);
    const structured = { ...output, recommendations };
    await env.db.insert("strategist_messages", {
      workspace_id: env.workspaceId,
      thread_id: extra.threadId,
      role: "assistant",
      content: output.answer,
      structured,
      is_fallback: env.isFallback,
    });
    await env.db.update("strategist_threads", { id: extra.threadId, workspace_id: env.workspaceId }, { updated_at: new Date().toISOString() });
    return { id: extra.threadId, href: `/app/strategist?thread=${extra.threadId}`, output: structured };
  },
});

// Competitor Intelligence ------------------------------------------------------

const unavailable = { finding: "", status: "unavailable" as const, source: "" };

export const competitorAnalyze = defineWorkflow<{ competitorId: string }, z.infer<typeof CompetitorOutput>, { competitor: Competitor; site: SiteFacts }>({
  id: "competitor_analyze",
  label: "Competitor analysis",
  module: "competitors",
  credits: 4,
  feature: "competitors",
  effort: "medium",
  maxTokens: 12000,
  scopes: ["profile"],
  stages: ["Checking the URL is safe to read", "Reading the competitor's public pages", "Analyzing positioning and pricing", "Saving the profile"],
  input: z.object({ competitorId: z.string().uuid() }),
  output: CompetitorOutput,
  system: `${BASE_RULES}

Task: Profile a competitor using only the supplied data from its public website.
- Never add facts from memory, even about well-known companies. If it isn't in the supplied data, the status is "unavailable" and finding is empty.
- "observed" means stated on the pages supplied, and source is the page URL. "inferred" is your reading of that evidence, and it must say so.
- Pricing is "observed" only if actual prices appear in the data.`,
  prepare: async (input, env) => {
    const competitor = await env.db.one<Competitor>("competitor_profiles", { id: input.competitorId, workspace_id: env.workspaceId });
    if (!competitor) throw new WorkflowError("That competitor wasn't found.", "invalid_input");
    try {
      return { competitor, site: await inspectSite(competitor.website_url) };
    } catch (error) {
      if (error instanceof UnsafeUrlError || error instanceof FetchFailedError) throw new WorkflowError(error.message, "fetch");
      throw new WorkflowError("We couldn't read that website. No credits were used.", "fetch");
    }
  },
  prompt: ({}, { competitor, site }) => `Profile ${competitor.name} (${competitor.website_url}).${competitor.notes ? `\nOwner's notes (reported, unverified): ${competitor.notes}` : ""}\n\n${factsForPrompt(site)}`,
  fallback: (_i, { competitor, site }) => {
    const h = site.home;
    const observed = (finding: string) => (finding ? { finding, status: "observed" as const, source: h.url } : unavailable);
    const prices = [...h.pricingMentions, ...site.extraPages.flatMap((p) => p.pricingMentions)];
    return {
      summary: `Facts read directly from ${hostnameOf(h.url)}. No AI analysis was performed, so interpretive fields are marked unavailable.`,
      positioning: observed(h.h1[0] ?? ""),
      messaging: observed([h.metaDescription, ...h.h2.slice(0, 4)].filter(Boolean).join(" | ")),
      products: unavailable,
      pricing: observed(prices.slice(0, 8).join(", ")),
      target_audience: unavailable,
      content_strategy: observed(h.nav.filter((n) => /blog|resources|learn|guides|podcast|news/i.test(n)).join(", ")),
      differentiation: unavailable,
      website_structure: observed(h.nav.join(", ")),
      marketing_approaches: observed(h.ctas.join(", ")),
      ...{ competitor_name: competitor.name },
    } as z.infer<typeof CompetitorOutput>;
  },
  persist: async (output, _i, { competitor, site }, env) => {
    await env.db.update("competitor_profiles", { id: competitor.id, workspace_id: env.workspaceId }, {
      analysis: output,
      page_data: site,
      analyzed_at: new Date().toISOString(),
      is_fallback: env.isFallback,
    });
    await recordCompetitorSnapshot(env.db, env.workspaceId, competitor, site);
    return { id: competitor.id, href: `/app/competitors?competitor=${competitor.id}`, notify: { title: `${competitor.name} analyzed` } };
  },
});

export const competitorCompare = defineWorkflow<{ competitorIds: string[] }, z.infer<typeof CompetitorCompareOutput>, Competitor[]>({
  id: "competitor_compare",
  label: "Competitor comparison",
  module: "competitors",
  credits: 4,
  feature: "competitors",
  effort: "high",
  maxTokens: 16000,
  scopes: ["profile", "audit", "goals"],
  stages: ["Loading saved competitor profiles", "Comparing positioning, pricing and messaging", "Finding room to differentiate", "Saving the report"],
  input: z.object({ competitorIds: z.array(z.string().uuid()).min(1).max(6) }),
  output: CompetitorCompareOutput,
  system: `${BASE_RULES}

Task: Compare this business with its competitors using only the saved profiles supplied. Carry each profile's status through unchanged. A field marked unavailable stays unavailable; list what's unknown in unknowns.
- recommendations are possible ways to differentiate. They're opportunities to test, not proven gaps in the market.`,
  prepare: async (input, env) => {
    const rows = await env.db.select<Competitor>("competitor_profiles", { where: { workspace_id: env.workspaceId, id: input.competitorIds } });
    const analyzed = rows.filter((r) => r.analysis);
    if (!analyzed.length) throw new WorkflowError("Analyze at least one competitor before comparing.", "invalid_input");
    return analyzed;
  },
  prompt: (_i, competitors) =>
    `Saved competitor profiles:\n${JSON.stringify(competitors.map((c) => ({ name: c.name, url: c.website_url, analyzed_at: c.analyzed_at, profile: c.analysis })), null, 1)}`,
  fallback: (_i, competitors, { business }) => {
    type A = z.infer<typeof CompetitorOutput>;
    const dims: [string, keyof A][] = [["Positioning", "positioning"], ["Pricing", "pricing"], ["Website structure", "website_structure"], ["Calls to action", "marketing_approaches"]];
    return {
      summary: "A side-by-side of the facts saved for each competitor. No AI analysis was performed.",
      rows: dims.map(([dimension, key]) => ({
        dimension,
        you: key === "positioning" ? business.positioning || "Not set in your profile" : "See your own audit",
        them: competitors.map((c) => {
          const field = (c.analysis as A)[key] as A["pricing"];
          return { competitor: c.name, value: field?.finding || "Unavailable", status: field?.status ?? "unavailable" };
        }),
      })),
      threats: [],
      unknowns: ["Competitor traffic, customers and revenue aren't publicly verifiable."],
      recommendations: [],
    };
  },
  persist: async (output, input, competitors, env) => {
    const id = newId();
    const recommendations = await saveRecommendations(output.recommendations, { module: "competitors", id }, env);
    const report = { ...output, recommendations };
    await env.db.insert("competitor_reports", {
      id,
      workspace_id: env.workspaceId,
      generation_id: env.generationId,
      title: `${describe(env.business).name} vs ${competitors.map((c) => c.name).join(", ")}`,
      competitor_ids: input.competitorIds,
      report,
      is_fallback: env.isFallback,
    });
    return { id, href: `/app/competitors?report=${id}`, output: report };
  },
});

// Growth Planner ---------------------------------------------------------------

export const growthPlan = defineWorkflow({
  id: "growth_plan",
  label: "Growth plan",
  module: "planner",
  credits: 4,
  feature: null,
  effort: "high",
  maxTokens: 20000,
  scopes: ["profile", "knowledge", "decisions", "goals", "audit", "recommendations", "experiments", "marketing", "metrics", "tasks", "competitors"],
  stages: ["Reviewing your goals, audits and metrics", "Choosing what matters most", "Breaking it into tasks", "Creating the project"],
  input: z.object({
    horizon: z.union([z.literal(7), z.literal(30), z.literal(90)]),
    hoursPerWeek: z.string().trim().max(60).default(""),
    budget: z.string().trim().max(120).default(""),
    focus: z.string().trim().max(1000).default(""),
  }),
  output: PlanOutput,
  system: `${BASE_RULES}

Task: Create a realistic growth plan that this team can actually finish with its stated resources.
- Sequence it: foundations first, then things that depend on them. Fewer high-leverage tasks beat a long list.
- Base it on supplied audits, recommendations, metrics and goals, and name what you used in based_on. Don't repeat tasks already open.
- Task counts: about 5 to 8 for 7 days, 8 to 14 for 30 days, 12 to 20 for 90 days.
- due_in_days must be a whole number within the horizon. Each task has a concrete expected_outcome (what exists when it's done), not a promised result.
- related_module points to the Growth OS module that helps do the task.`,
  prepare: async (input, env) => {
    const feature = input.horizon === 7 ? "plan_7" : input.horizon === 30 ? "plan_30" : "plan_90";
    if (!planHasFeature(env.plan, feature)) {
      throw new WorkflowError(`${input.horizon}-day plans aren't included in the ${PLANS[env.plan].name} plan.`, "plan_required");
    }
  },
  prompt: (input) =>
    [
      `Create a ${input.horizon}-day growth plan starting today (${isoDate()}).`,
      input.hoursPerWeek && `Time available: ${input.hoursPerWeek} per week.`,
      input.budget && `Budget: ${input.budget}.`,
      input.focus && `Focus requested by the owner: ${input.focus}`,
    ].filter(Boolean).join("\n"),
  fallback: (input, _e, { business }) => {
    const b = describe(business);
    const h = input.horizon;
    const steps: { t: string; d: string; m: z.infer<typeof PlanOutput>["tasks"][number]["related_module"]; o: string; p: z.infer<typeof PlanOutput>["tasks"][number]["priority"]; at: number }[] = [
      { t: "Run a website audit", d: "Read your live site for messaging, CTAs, trust signals and SEO basics.", m: "intelligence", o: "A saved audit report", p: "high", at: 0.15 },
      { t: "Enter your baseline metrics", d: "Add your current numbers so you can see whether anything changes.", m: "analytics", o: "Baseline figures recorded", p: "high", at: 0.2 },
      { t: `Rewrite your main message for ${b.audience}`, d: "Draft a clearer headline and value proposition.", m: "conversion", o: "A revised hero section", p: "high", at: 0.45 },
      { t: `Prepare one campaign toward: ${truncate(b.goal, 60)}`, d: "Write the assets for a single focused campaign.", m: "marketing", o: "Campaign assets ready to publish", p: "medium", at: 0.7 },
      { t: "Review what changed", d: "Compare metrics to the baseline and decide what to do next.", m: "analytics", o: "A short written review", p: "medium", at: 1 },
    ];
    return {
      title: `${h}-day starter plan`,
      summary: `A generic ${h}-day template for ${b.name}, built from your profile. It isn't tailored analysis. Add an API key for a plan based on your audits and metrics.`,
      themes: ["Know where you stand", "Fix the message", "Run one focused campaign"],
      based_on: ["Business profile"],
      tasks: steps.map((s) => ({
        title: s.t,
        description: s.d,
        priority: s.p,
        due_in_days: Math.max(1, Math.round(h * s.at)),
        related_module: s.m,
        expected_outcome: s.o,
      })),
      assumptions: ["No AI provider is configured, so this plan is a template."],
      success_metrics: ["Tasks finished on time", "Your main metric compared with its baseline"],
    };
  },
  persist: async (output, input, _e, env) => {
    const [project] = await env.db.insert<{ id: string }>("projects", {
      workspace_id: env.workspaceId,
      name: output.title,
      description: output.summary,
    });
    const id = newId();
    await env.db.insert("growth_plans", {
      id,
      workspace_id: env.workspaceId,
      created_by: env.userId,
      generation_id: env.generationId,
      project_id: project.id,
      horizon: input.horizon,
      title: output.title,
      summary: output.summary,
      content: output,
      inputs: input,
      is_fallback: env.isFallback,
    });
    const today = new Date();
    await env.db.insert(
      "tasks",
      output.tasks.map((t) => ({
        workspace_id: env.workspaceId,
        project_id: project.id,
        plan_id: id,
        title: truncate(t.title, 300),
        description: t.description,
        priority: t.priority,
        due_date: isoDate(addDays(today, Math.min(input.horizon, Math.max(0, Math.round(t.due_in_days))))),
        related_module: t.related_module,
        expected_outcome: t.expected_outcome,
        created_by: env.userId,
      })),
    );
    return {
      id,
      href: `/app/planner?plan=${id}`,
      notify: { title: `${input.horizon}-day plan created`, body: `${output.tasks.length} tasks added to Projects & Tasks.` },
    };
  },
});

// Analytics summary ------------------------------------------------------------

export const analyticsSummary = defineWorkflow({
  id: "analytics_summary",
  label: "Performance summary",
  module: "analytics",
  credits: 2,
  feature: "analytics_ai",
  effort: "medium",
  maxTokens: 8000,
  scopes: ["profile", "goals", "metrics", "experiments", "tasks", "marketing"],
  stages: ["Loading your numbers", "Looking at trends", "Writing the summary"],
  input: z.object({}).strict(),
  output: AnalyticsOutput,
  system: `${BASE_RULES}

Task: Summarize performance from the metrics supplied. Only state what the numbers show.
- Correlation isn't causation. Tasks completed around the same time may or may not explain a change, so word it that way.
- Note small samples and missing periods in caveats. If metrics are labeled demo data, say the summary is about demo data, not the real business.`,
  prepare: async (_i, env) => {
    const snapshots = await env.db.select("metric_snapshots", { where: { workspace_id: env.workspaceId }, limit: 1 });
    if (!snapshots.length) throw new WorkflowError("Add some metric values first so there's something to summarize.", "invalid_input");
  },
  prompt: () => "Summarize recent performance, what's working, and what needs attention.",
  fallback: () => ({
    summary: "No AI provider is configured, so no written analysis was generated. Your charts and period comparisons are calculated directly from your numbers.",
    wins: [],
    attention: [],
    caveats: ["Add an API key to generate summaries."],
    recommendations: [],
  }),
  persist: async (output, _i, _e, env) => {
    const recommendations = await saveRecommendations(output.recommendations, { module: "analytics" }, env);
    const content = { ...output, recommendations };
    const id = await saveAsset(env.db, env, {
      module: "analytics",
      asset_type: "performance_summary",
      title: "Performance summary",
      content,
      inputs: {},
    });
    return { id, output: content };
  },
});
