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

export const ContentPlanOutput = z.object({
  title: z.string(),
  strategy: z.string().describe("In plain words: what kind of content this business should post and why, for its audience and stage."),
  pillars: z.array(z.object({ name: z.string(), why: z.string(), example: z.string() })),
  posts: z.array(z.object({
    day: z.enum(["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]),
    platform: z.string(),
    format: z.string().describe("For example carousel, short video, photo post, story or text post"),
    pillar: z.string(),
    idea: z.string().describe("One sentence on what this post is about, specific to this business"),
    why_this_works: z.string(),
    pov: z.object({
      perspective: z.string().describe("Whose eyes the viewer sees through, such as founder talking to camera, customer's point of view, or over-the-shoulder"),
      how_to_do_it: z.string(),
    }),
    hook: z.string().describe("The exact first line or opening words"),
    structure: z.array(z.object({
      label: z.string().describe("Slide 1, Shot 2, Paragraph 1 and so on"),
      show: z.string().describe("Exactly what appears on screen or in the image"),
      say: z.string().describe("The exact words: on-screen text, voiceover or paragraph"),
    })),
    visuals: z.object({
      image_direction: z.string().describe("What to photograph, film or design, concrete enough to do with a phone"),
      framing: z.string(),
      style: z.string().describe("Lighting, colors, text placement"),
      avoid: z.string(),
    }),
    writing: z.object({
      caption: z.string().describe("The complete caption, ready to paste. Use [placeholders] for facts you weren't given."),
      tone_notes: z.string(),
    }),
    call_to_action: z.string(),
    hashtags: z.array(z.string()),
    time_needed: z.string(),
    checklist: z.array(z.string()).describe("3 to 6 specific actions needed to make and publish this post"),
    how_to_measure: z.string(),
  })),
  avoid: z.array(z.string()).describe("Common content mistakes for this business to skip"),
  assumptions: z.array(z.string()),
});

export const LaunchPathOutput = z.object({
  title: z.string(),
  reassurance: z.string().describe("Two honest sentences for someone who feels lost. Warm, no empty promises or guarantees."),
  summary: z.string().describe("What this path does, in everyday words"),
  phases: z.array(z.object({
    name: z.string(),
    goal: z.string(),
    steps: z.array(z.object({
      title: z.string().describe("A specific action starting with a verb"),
      explanation: z.string().describe("What this means in everyday words"),
      why_it_matters: z.string(),
      exact_steps: z.array(z.string()).describe("What to do, click by click or sentence by sentence"),
      time_needed: z.string(),
      done_when: z.string().describe("How they'll know this is finished"),
      related_module: RelatedModule,
      due_in_days: z.number(),
      terms: z.array(z.object({ term: z.string(), meaning: z.string() })).describe("Any marketing word used here, explained simply. Empty if none."),
    })),
  })),
  ignore_for_now: z.array(z.object({ thing: z.string(), why: z.string() })).describe("Things beginners feel they should do but can safely skip at this stage"),
  assumptions: z.array(z.string()),
});

export const AnalyticsOutput = z.object({
  summary: z.string(),
  wins: z.array(z.string()),
  attention: z.array(z.object({ metric: z.string(), observation: z.string(), suggested_next: z.string() })),
  caveats: z.array(z.string()),
  recommendations: Recs,
});
