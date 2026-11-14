/**
 * The single source of truth for plans. Prices, credit allowances and feature access
 * are changed here; nothing else in the app hardcodes them.
 * The prices below are initial placeholders until pricing is decided.
 */

export type PlanId = "free" | "starter" | "pro" | "agency";

export type Feature =
  | "launch_path"
  | "content_plan"
  | "audits"
  | "strategist"
  | "plan_7"
  | "plan_30"
  | "plan_90"
  | "marketing"
  | "pricing"
  | "retention"
  | "conversion"
  | "competitors"
  | "analytics_ai"
  | "exports"
  | "automations"
  | "integrations"
  | "experiments"
  | "creative_studio";

export type Plan = {
  id: PlanId;
  name: string;
  tagline: string;
  monthlyPrice: number;
  /** Env var holding the Stripe Price id for this plan. */
  stripePriceEnv: string | null;
  creditsPerMonth: number;
  auditsPerMonth: number;
  maxWorkspaces: number;
  maxCompetitors: number;
  maxMembers: number;
  trialDays: number;
  /** Internal safety limit on what a workspace can cost in AI per month, in USD. Credits normally run out first. */
  costCapUsd: number;
  features: Feature[];
  highlights: string[];
};

const STARTER_FEATURES: Feature[] = [
  "launch_path", "content_plan", "audits", "strategist", "plan_7", "plan_30", "marketing", "pricing", "retention", "conversion", "analytics_ai", "exports", "experiments", "integrations", "creative_studio",
];
const PRO_FEATURES: Feature[] = [...STARTER_FEATURES, "plan_90", "competitors", "automations"];

export const PLANS: Record<PlanId, Plan> = {
  free: {
    id: "free",
    name: "Free",
    tagline: "See where you stand",
    monthlyPrice: 0,
    stripePriceEnv: null,
    creditsPerMonth: 25,
    auditsPerMonth: 2,
    maxWorkspaces: 1,
    maxCompetitors: 0,
    maxMembers: 1,
    trialDays: 0,
    costCapUsd: 5,
    features: ["launch_path", "content_plan", "audits", "strategist", "plan_7"],
    highlights: ["25 AI credits a month", "Launch Path for new businesses", "Content Planner", "2 website audits a month", "7-day growth plans", "Projects and tasks"],
  },
  starter: {
    id: "starter",
    name: "Starter",
    tagline: "Start executing",
    monthlyPrice: 29,
    stripePriceEnv: "STRIPE_PRICE_STARTER",
    creditsPerMonth: 200,
    auditsPerMonth: 10,
    maxWorkspaces: 1,
    maxCompetitors: 0,
    maxMembers: 3,
    trialDays: 14,
    costCapUsd: 40,
    features: STARTER_FEATURES,
    highlights: ["200 AI credits a month", "Marketing Studio", "Social Creative Studio", "Experiments and integrations", "Pricing, retention and conversion tools", "30-day growth plans", "Up to 3 people"],
  },
  pro: {
    id: "pro",
    name: "Pro",
    tagline: "Run the whole system",
    monthlyPrice: 79,
    stripePriceEnv: "STRIPE_PRICE_PRO",
    creditsPerMonth: 750,
    auditsPerMonth: 40,
    maxWorkspaces: 2,
    maxCompetitors: 10,
    maxMembers: 10,
    trialDays: 14,
    costCapUsd: 120,
    features: PRO_FEATURES,
    highlights: ["750 AI credits a month", "Full strategy tools", "90-day growth plans", "Competitor monitoring", "Automations", "Up to 10 people"],
  },
  agency: {
    id: "agency",
    name: "Agency",
    tagline: "For client work",
    monthlyPrice: 199,
    stripePriceEnv: "STRIPE_PRICE_AGENCY",
    creditsPerMonth: 2500,
    auditsPerMonth: 150,
    maxWorkspaces: 25,
    maxCompetitors: 25,
    maxMembers: 50,
    trialDays: 14,
    costCapUsd: 400,
    features: PRO_FEATURES,
    highlights: ["2,500 AI credits a month", "Up to 25 business workspaces", "One workspace per client", "Everything in Pro", "Exportable client reports"],
  },
};

export const PLAN_ORDER: PlanId[] = ["free", "starter", "pro", "agency"];

/** Credits per run, as shown publicly. A unit test keeps this in step with the workflow definitions. */
export const WORKFLOW_CREDITS = [
  { id: "website_audit", label: "Website audit", credits: 5 },
  { id: "competitor_analyze", label: "Competitor analysis", credits: 4 },
  { id: "competitor_compare", label: "Competitor comparison", credits: 4 },
  { id: "growth_plan", label: "Growth plan", credits: 4 },
  { id: "launch_path", label: "Launch path", credits: 4 },
  { id: "content_plan", label: "Content plan", credits: 3 },
  { id: "pricing_advisor", label: "Pricing advice", credits: 3 },
  { id: "retention_optimizer", label: "Retention work", credits: 3 },
  { id: "conversion_studio", label: "Conversion work", credits: 3 },
  { id: "marketing_generate", label: "Marketing draft", credits: 2 },
  { id: "strategist_chat", label: "Strategist answer", credits: 2 },
  { id: "analytics_summary", label: "Performance summary", credits: 2 },
  { id: "creative_slides", label: "Carousel slides", credits: 3 },
  { id: "creative_concepts", label: "Carousel concepts", credits: 2 },
  { id: "creative_edit", label: "Slide edit", credits: 1 },
  { id: "creative_style", label: "Reference analysis", credits: 1 },
  { id: "business_summary", label: "Business summary", credits: 1 },
];

export function planHasFeature(plan: PlanId, feature: Feature) {
  return PLANS[plan].features.includes(feature);
}

export function minimumPlanFor(feature: Feature): Plan {
  return PLANS[PLAN_ORDER.find((id) => planHasFeature(id, feature)) ?? "agency"];
}

export const FEATURE_LABELS: Record<Feature, string> = {
  launch_path: "Launch Path",
  content_plan: "Content Planner",
  audits: "Website audits",
  strategist: "Growth Strategist",
  plan_7: "7-day plans",
  plan_30: "30-day plans",
  plan_90: "90-day plans",
  marketing: "Marketing Studio",
  pricing: "Pricing & Monetization",
  retention: "Onboarding & Retention",
  conversion: "Conversion Studio",
  competitors: "Competitor Intelligence",
  analytics_ai: "AI performance summaries",
  exports: "Report exports",
  automations: "Automations",
  integrations: "Integrations",
  experiments: "Experiment tracking",
  creative_studio: "Social Creative Studio",
};
