import { z } from "zod";
import { MODULE_IDS } from "@/lib/domain";

/**
 * Output schemas for every workflow. They're sent to the API as structured-output
 * formats and validated again on receipt. Fields are always required and use empty
 * strings or arrays for "nothing", which keeps the schemas simple for the model.
 */

export const Evidence = z.enum(["verified", "reported", "assumption", "hypothesis"]);
export type EvidenceLevel = z.infer<typeof Evidence>;

export const Finding = z.object({
  statement: z.string(),
  evidence: Evidence.describe(
    "verified = directly observed in supplied website data or metrics; reported = stated by the owner; assumption = reasonable but unconfirmed; hypothesis = needs testing",
  ),
  source: z.string().describe("Where this comes from, such as a page URL or 'business profile'. Empty if none."),
});
export type FindingT = z.infer<typeof Finding>;

export const Priority = z.enum(["urgent", "high", "medium", "low"]);
export const RelatedModule = z.enum(MODULE_IDS);

export const Recommendation = z.object({
  title: z.string(),
  what: z.string().describe("What to do"),
  why: z.string().describe("Why it matters for this business"),
  expected_benefit: z.string().describe("Likely benefit, qualitative. Never a guaranteed or invented number."),
  steps: z.array(z.string()),
  priority: Priority,
  assumptions: z.array(z.string()),
  success_measure: z.string(),
  related_module: RelatedModule,
});
export type RecommendationT = z.infer<typeof Recommendation> & { id?: string };

const Recs = z.array(Recommendation);

export const BusinessSummaryOutput = z.object({
  summary: z.string(),
  positioning_read: z.string(),
  known_gaps: z.array(z.string()),
  next_action: z.object({ title: z.string(), why: z.string(), module: RelatedModule }),
});

export const AuditOutput = z.object({
  executive_summary: z.string(),
  business_understanding: z.object({
    positioning: z.string(),
    value_proposition: z.string(),
    products_services: z.string(),
    target_audience_signals: z.string(),
  }),
  verified_observations: z.array(z.object({ area: z.string(), observation: z.string(), source: z.string() })),
  assumptions: z.array(Finding),
  strengths: z.array(Finding),
  weaknesses: z.array(Finding),
  opportunities: z.array(Finding),
  improvement_areas: z.array(Finding),
  messaging_inconsistencies: z.array(Finding),
  seo_basics: z.array(z.object({ check: z.string(), status: z.enum(["pass", "issue", "unknown"]), detail: z.string() })),
  recommendations: Recs,
});

export const MarketingOutput = z.object({
  title: z.string(),
  pieces: z.array(z.object({ label: z.string(), content: z.string(), notes: z.string() })),
  rationale: z.string(),
  assumptions: z.array(z.string()),
});

export const StrategistOutput = z.object({
  answer: z.string().describe("The direct answer in plain paragraphs. Use blank lines between paragraphs."),
  recommendations: Recs,
  assumptions: z.array(z.string()),
  sources_used: z.array(z.string()),
  follow_up_questions: z.array(z.string()),
});

export const PricingOutput = z.object({
  assessment: z.string(),
  data_backed: z.array(Finding).describe("Only conclusions supported by actual customer, revenue or website data supplied. Empty if none."),
  general_guidance: z.array(z.string()).describe("General strategic guidance not based on this business's data."),
  weaknesses: z.array(Finding),
  tiers: z.array(z.object({
    name: z.string(), price_guidance: z.string(), best_for: z.string(), includes: z.array(z.string()), rationale: z.string(),
  })),
  packaging_options: z.array(z.object({ name: z.string(), description: z.string(), tradeoff: z.string() })),
  upsells: z.array(z.object({ offer: z.string(), trigger: z.string(), rationale: z.string() })),
  page_messaging: z.array(z.object({ element: z.string(), copy: z.string() })),
  recommendations: Recs,
});

export const RetentionOutput = z.object({
  summary: z.string(),
  friction_points: z.array(Finding),
  emails: z.array(z.object({ timing: z.string(), subject: z.string(), preview: z.string(), body: z.string(), goal: z.string() })),
  campaigns: z.array(z.object({ name: z.string(), audience: z.string(), trigger: z.string(), message: z.string(), metric: z.string() })),
  churn_risks: z.array(z.object({ risk: z.string(), evidence: Evidence, signal: z.string(), response: z.string() })),
  recommendations: Recs,
});

export const ConversionOutput = z.object({
  summary: z.string(),
  friction: z.array(Finding),
  headlines: z.array(z.string()),
  ctas: z.array(z.string()),
  value_propositions: z.array(z.string()),
  alternative_messaging: z.array(z.object({ angle: z.string(), headline: z.string(), subhead: z.string() })),
  page_structure: z.array(z.object({ section: z.string(), purpose: z.string(), headline: z.string(), body: z.string(), cta: z.string() })),
  ab_tests: z.array(z.object({ hypothesis: z.string(), control: z.string(), variant: z.string(), metric: z.string() })),
  trust_signals: z.array(z.object({ signal: z.string(), placement: z.string(), why: z.string() })),
  recommendations: Recs,
});

const CompetitorField = z.object({
  finding: z.string().describe("Empty when unavailable"),
  status: z.enum(["observed", "inferred", "unavailable"]).describe("observed = stated on the site; inferred = your reading of it; unavailable = no public evidence found"),
  source: z.string(),
});

export const CompetitorOutput = z.object({
  summary: z.string(),
  positioning: CompetitorField,
  messaging: CompetitorField,
  products: CompetitorField,
  pricing: CompetitorField,
  target_audience: CompetitorField,
  content_strategy: CompetitorField,
  differentiation: CompetitorField,
  website_structure: CompetitorField,
  marketing_approaches: CompetitorField,
});

export const CompetitorCompareOutput = z.object({
  summary: z.string(),
  rows: z.array(z.object({
    dimension: z.string(),
    you: z.string(),
    them: z.array(z.object({ competitor: z.string(), value: z.string(), status: z.enum(["observed", "inferred", "unavailable"]) })),
  })),
  threats: z.array(Finding),
  unknowns: z.array(z.string()),
  recommendations: Recs,
});

export const PlanOutput = z.object({
  title: z.string(),
  summary: z.string(),
  themes: z.array(z.string()),
  based_on: z.array(z.string()).describe("Which supplied information shaped the plan"),
  tasks: z.array(z.object({
    title: z.string(),
    description: z.string(),
    priority: Priority,
    due_in_days: z.number().describe("Whole days from today, within the plan's horizon"),
    related_module: RelatedModule,
    expected_outcome: z.string(),
  })),
  assumptions: z.array(z.string()),
  success_metrics: z.array(z.string()),
});

export const AnalyticsOutput = z.object({
  summary: z.string(),
  wins: z.array(z.string()),
  attention: z.array(z.object({ metric: z.string(), observation: z.string(), suggested_next: z.string() })),
  caveats: z.array(z.string()),
  recommendations: Recs,
});
