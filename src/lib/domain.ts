/** Shared domain vocabulary. Safe to import from client and server. */

export const BUSINESS_MODELS = [
  { id: "saas", label: "SaaS / software", hint: "Subscriptions, seats, usage" },
  { id: "ecommerce", label: "E-commerce store", hint: "Physical products, orders" },
  { id: "digital_products", label: "Digital products", hint: "Courses, templates, downloads" },
  { id: "agency", label: "Agency", hint: "Client retainers and projects" },
  { id: "creator", label: "Creator / personal brand", hint: "Audience, content, offers" },
  { id: "consulting", label: "Consultant or coach", hint: "Expertise, engagements" },
  { id: "services", label: "Online service business", hint: "Bookings, recurring services" },
  { id: "startup", label: "Startup", hint: "Pre-product-market fit, new venture" },
  { id: "other", label: "Something else", hint: "Another internet-based business" },
] as const;
export type BusinessModel = (typeof BUSINESS_MODELS)[number]["id"];

export const STAGES = [
  { id: "idea", label: "Idea", hint: "Not selling yet" },
  { id: "early", label: "Early", hint: "First customers" },
  { id: "growing", label: "Growing", hint: "Repeatable sales" },
  { id: "established", label: "Established", hint: "Optimizing at scale" },
] as const;
export type Stage = (typeof STAGES)[number]["id"];

export type MarketingExperience = "beginner" | "experienced";

export const CHALLENGES = [
  "Not enough traffic",
  "Visitors don't convert",
  "Unclear positioning",
  "Pricing feels wrong",
  "Customers churn",
  "Inconsistent marketing",
  "No clear priorities",
  "Strong competitors",
  "Limited time or budget",
];

export type ModelQuestion = { key: string; label: string; placeholder: string };

/** Onboarding questions that adapt to the business model. All optional. */
export const MODEL_QUESTIONS: Record<BusinessModel, ModelQuestion[]> = {
  saas: [
    { key: "pricing", label: "How do you charge today?", placeholder: "e.g. $29/mo per seat, free trial" },
    { key: "acquisition", label: "Where do new customers come from?", placeholder: "e.g. SEO, referrals, outbound" },
    { key: "activation", label: "What is the moment users first get value?", placeholder: "e.g. first report created" },
    { key: "retention", label: "What do you know about retention?", placeholder: "e.g. around 4% monthly churn" },
  ],
  ecommerce: [
    { key: "catalog", label: "What do you sell most?", placeholder: "e.g. skincare sets, 40 SKUs" },
    { key: "aov", label: "Average order value", placeholder: "e.g. $62" },
    { key: "conversion", label: "Store conversion rate, if known", placeholder: "e.g. 1.8%" },
    { key: "acquisition", label: "Main acquisition channels", placeholder: "e.g. Meta ads, Instagram, email" },
  ],
  digital_products: [
    { key: "offers", label: "What are your main products?", placeholder: "e.g. $199 course, $29 templates" },
    { key: "funnel", label: "How do people find and buy them?", placeholder: "e.g. newsletter to sales page" },
    { key: "audience", label: "How large is your audience or list?", placeholder: "e.g. 6,000 subscribers" },
  ],
  agency: [
    { key: "services", label: "Core services and typical deal size", placeholder: "e.g. SEO retainers, $3k/mo" },
    { key: "pipeline", label: "How do you win clients today?", placeholder: "e.g. referrals, cold email" },
    { key: "capacity", label: "How much client capacity do you have?", placeholder: "e.g. room for 3 more clients" },
  ],
  creator: [
    { key: "audience", label: "Audience size and where it lives", placeholder: "e.g. 40k on YouTube, 8k newsletter" },
    { key: "platforms", label: "Content platforms you publish on", placeholder: "e.g. YouTube weekly, LinkedIn daily" },
    { key: "offers", label: "What do you sell?", placeholder: "e.g. community, sponsorships, course" },
    { key: "monetization", label: "Which income stream matters most?", placeholder: "e.g. moving away from sponsors" },
  ],
  consulting: [
    { key: "offer", label: "Core offer and price", placeholder: "e.g. 3-month program, $6,000" },
    { key: "leads", label: "Where do clients come from?", placeholder: "e.g. LinkedIn, speaking, referrals" },
    { key: "capacity", label: "How many clients can you take on?", placeholder: "e.g. 8 at a time" },
  ],
  services: [
    { key: "services", label: "Main services and pricing", placeholder: "e.g. bookkeeping from $400/mo" },
    { key: "leads", label: "How do customers find you?", placeholder: "e.g. Google, partners" },
    { key: "repeat", label: "How often do customers come back?", placeholder: "e.g. monthly retainers" },
  ],
  startup: [
    { key: "traction", label: "What traction do you have so far?", placeholder: "e.g. 12 paying pilots" },
    { key: "acquisition", label: "What have you tried for acquisition?", placeholder: "e.g. founder sales, Product Hunt" },
    { key: "hypothesis", label: "What is the riskiest assumption right now?", placeholder: "e.g. teams will pay monthly" },
  ],
  other: [
    { key: "revenue_model", label: "How do you make money?", placeholder: "e.g. ads, memberships, licensing" },
    { key: "acquisition", label: "How do people find you?", placeholder: "e.g. search, word of mouth" },
  ],
};

export type MetricDef = { key: string; label: string; unit: "number" | "currency" | "percent"; higherIsBetter: boolean };

const M = {
  revenue: { key: "revenue", label: "Revenue", unit: "currency", higherIsBetter: true },
  sales: { key: "sales", label: "Sales", unit: "number", higherIsBetter: true },
  leads: { key: "leads", label: "Leads", unit: "number", higherIsBetter: true },
  visitors: { key: "visitors", label: "Website visitors", unit: "number", higherIsBetter: true },
  conversion: { key: "conversion_rate", label: "Conversion rate", unit: "percent", higherIsBetter: true },
  aov: { key: "aov", label: "Average order value", unit: "currency", higherIsBetter: true },
  cac: { key: "cac", label: "Customer acquisition cost", unit: "currency", higherIsBetter: false },
  ltv: { key: "ltv", label: "Customer lifetime value", unit: "currency", higherIsBetter: true },
  mrr: { key: "mrr", label: "Monthly recurring revenue", unit: "currency", higherIsBetter: true },
  churn: { key: "churn", label: "Churn", unit: "percent", higherIsBetter: false },
  emailOpen: { key: "email_open_rate", label: "Email open rate", unit: "percent", higherIsBetter: true },
  emailClick: { key: "email_click_rate", label: "Email click rate", unit: "percent", higherIsBetter: true },
  subscribers: { key: "subscribers", label: "Subscribers", unit: "number", higherIsBetter: true },
  campaignRoas: { key: "campaign_roas", label: "Campaign ROAS", unit: "number", higherIsBetter: true },
  arr: { key: "arr", label: "Annual recurring revenue", unit: "currency", higherIsBetter: true },
  activation: { key: "activation_rate", label: "Activation rate", unit: "percent", higherIsBetter: true },
  expansion: { key: "expansion_revenue", label: "Expansion revenue", unit: "currency", higherIsBetter: true },
  cartAbandon: { key: "cart_abandonment", label: "Cart abandonment", unit: "percent", higherIsBetter: false },
  repeatPurchase: { key: "repeat_purchase_rate", label: "Repeat purchase rate", unit: "percent", higherIsBetter: true },
  margin: { key: "gross_margin", label: "Gross margin", unit: "percent", higherIsBetter: true },
  pipeline: { key: "pipeline_value", label: "Pipeline value", unit: "currency", higherIsBetter: true },
  proposalConv: { key: "proposal_conversion", label: "Proposal conversion", unit: "percent", higherIsBetter: true },
  clientRetention: { key: "client_retention", label: "Client retention", unit: "percent", higherIsBetter: true },
  revPerClient: { key: "revenue_per_client", label: "Revenue per client", unit: "currency", higherIsBetter: true },
  audienceGrowth: { key: "audience_growth", label: "Audience growth", unit: "number", higherIsBetter: true },
  engagement: { key: "engagement_rate", label: "Engagement rate", unit: "percent", higherIsBetter: true },
  offerConv: { key: "offer_conversion", label: "Offer conversion", unit: "percent", higherIsBetter: true },
  refunds: { key: "refund_rate", label: "Refund rate", unit: "percent", higherIsBetter: false },
  bookingConv: { key: "booking_conversion", label: "Booking conversion", unit: "percent", higherIsBetter: true },
  utilization: { key: "utilization", label: "Service utilization", unit: "percent", higherIsBetter: true },
} satisfies Record<string, MetricDef>;

export const ALL_METRICS: MetricDef[] = Object.values(M);

/** The metrics suggested first for each business model; every metric stays available. */
export const MODEL_METRICS: Record<BusinessModel, MetricDef[]> = {
  saas: [M.mrr, M.arr, M.churn, M.activation, M.expansion, M.cac, M.ltv, M.conversion, M.visitors],
  ecommerce: [M.revenue, M.aov, M.conversion, M.cartAbandon, M.repeatPurchase, M.cac, M.margin, M.sales, M.visitors],
  digital_products: [M.revenue, M.sales, M.conversion, M.refunds, M.subscribers, M.cac, M.emailOpen, M.visitors],
  agency: [M.revenue, M.leads, M.pipeline, M.proposalConv, M.clientRetention, M.revPerClient, M.cac],
  creator: [M.subscribers, M.audienceGrowth, M.engagement, M.offerConv, M.revenue, M.emailOpen, M.emailClick],
  consulting: [M.revenue, M.leads, M.bookingConv, M.ltv, M.utilization, M.clientRetention, M.visitors],
  services: [M.revenue, M.leads, M.bookingConv, M.ltv, M.utilization, M.clientRetention, M.cac],
  startup: [M.leads, M.activation, M.mrr, M.churn, M.conversion, M.visitors, M.cac],
  other: [M.revenue, M.leads, M.visitors, M.conversion, M.sales, M.cac],
};

export const MODULES = {
  general: { label: "General", href: "/app/tasks" },
  launch: { label: "Launch Path", href: "/app/launch" },
  content: { label: "Content Planner", href: "/app/content" },
  intelligence: { label: "Business Intelligence", href: "/app/intelligence" },
  marketing: { label: "Marketing Studio", href: "/app/marketing" },
  strategist: { label: "Growth Strategist", href: "/app/strategist" },
  pricing: { label: "Pricing & Monetization", href: "/app/pricing" },
  retention: { label: "Onboarding & Retention", href: "/app/retention" },
  conversion: { label: "Conversion Studio", href: "/app/conversion" },
  competitors: { label: "Competitor Intelligence", href: "/app/competitors" },
  analytics: { label: "Analytics", href: "/app/analytics" },
  creative: { label: "Social Creative Studio", href: "/app/creative" },
  experiments: { label: "Experiments", href: "/app/experiments" },
  planner: { label: "Growth Planner", href: "/app/planner" },
} as const;
export type ModuleId = keyof typeof MODULES;
export const MODULE_IDS = Object.keys(MODULES) as [ModuleId, ...ModuleId[]];

export const PRIORITIES = ["urgent", "high", "medium", "low"] as const;
export type Priority = (typeof PRIORITIES)[number];
export const TASK_STATUSES = [
  { id: "todo", label: "To do" },
  { id: "in_progress", label: "In progress" },
  { id: "blocked", label: "Blocked" },
  { id: "done", label: "Done" },
] as const;
export type TaskStatus = (typeof TASK_STATUSES)[number]["id"];

// Row shapes -----------------------------------------------------------------

export type BusinessProfile = {
  id: string;
  workspace_id: string;
  name: string;
  website_url: string | null;
  business_model: BusinessModel;
  description: string;
  products: string;
  target_audience: string;
  main_goal: string;
  stage: Stage;
  marketing_experience: MarketingExperience;
  challenges: string[];
  performance_notes: string;
  model_answers: Record<string, string>;
  positioning: string;
  ai_summary: { summary: string; positioning_read: string; known_gaps: string[]; is_fallback?: boolean } | null;
  next_action: { title: string; why: string; module: ModuleId } | null;
  updated_at: string;
};

export type Task = {
  id: string;
  workspace_id: string;
  project_id: string | null;
  plan_id: string | null;
  title: string;
  description: string;
  priority: Priority;
  status: TaskStatus;
  due_date: string | null;
  related_module: string;
  expected_outcome: string;
  notes: string;
  assignee_id: string | null;
  recurrence: "none" | "daily" | "weekly" | "monthly";
  recommendation_id: string | null;
  experiment_id: string | null;
  completed_at: string | null;
  created_at: string;
};

export type Project = { id: string; name: string; description: string; status: string; target_date: string | null; created_at: string };

export type RecommendationRow = {
  id: string;
  source_module: string;
  source_id: string | null;
  title: string;
  what: string;
  why: string;
  expected_benefit: string;
  steps: string[];
  priority: Priority;
  assumptions: string[];
  success_measure: string;
  related_module: string;
  status: "open" | "converted" | "dismissed";
  task_id: string | null;
  is_fallback: boolean;
  created_at: string;
};

export type Metric = {
  id: string;
  key: string;
  label: string;
  unit: "number" | "currency" | "percent";
  higher_is_better: boolean;
  is_demo: boolean;
  source: string;
  is_custom: boolean;
  description: string;
  alert_below: number | null;
  alert_above: number | null;
};
export type MetricSnapshot = {
  id: string;
  metric_id: string;
  period_date: string;
  value: number;
  note: string;
  is_demo: boolean;
  source: string;
  created_at: string;
};
export type Goal = {
  id: string;
  title: string;
  description: string;
  metric_id: string | null;
  target_value: number | null;
  target_date: string | null;
  status: string;
};
export type GeneratedAsset = {
  id: string;
  module: string;
  asset_type: string;
  title: string;
  content: Record<string, unknown>;
  inputs: Record<string, unknown>;
  campaign_id: string | null;
  generation_id: string | null;
  approval: "draft" | "in_review" | "approved";
  version: number;
  is_fallback: boolean;
  created_at: string;
  updated_at: string;
};
export type Campaign = {
  id: string;
  name: string;
  objective: string;
  audience: string;
  brief: string;
  status: string;
  start_date: string | null;
  end_date: string | null;
  channels: string[];
  budget: string;
  kpis: string;
  persona_id: string | null;
  metric_id: string | null;
  results_summary: string;
  created_at: string;
};
export type Audit = {
  id: string;
  url: string;
  title: string;
  page_data: Record<string, unknown>;
  report: Record<string, unknown> | null;
  is_fallback: boolean;
  created_at: string;
};
export type Competitor = {
  id: string;
  name: string;
  website_url: string;
  notes: string;
  page_data: Record<string, unknown> | null;
  analysis: Record<string, unknown> | null;
  analyzed_at: string | null;
  is_fallback: boolean;
  created_at: string;
};
export type GrowthPlan = {
  id: string;
  horizon: 7 | 30 | 90;
  title: string;
  summary: string;
  content: Record<string, unknown>;
  project_id: string | null;
  status: string;
  is_fallback: boolean;
  created_at: string;
};
export type NotificationRow = {
  id: string;
  kind: string;
  title: string;
  body: string;
  href: string | null;
  read_at: string | null;
  created_at: string;
};

export const SETTINGS_TABS = [
  ["profile", "Profile"],
  ["business", "Business"],
  ["workspace", "Workspace"],
  ["subscription", "Subscription"],
  ["usage", "AI usage"],
  ["notifications", "Notifications"],
  ["integrations", "Integrations"],
  ["account", "Account"],
] as const;

// Platform additions ------------------------------------------------------------

export const ROLES = [
  { id: "owner", label: "Owner", hint: "Full control, including billing and deleting the workspace" },
  { id: "admin", label: "Admin", hint: "Manages people, billing and all work" },
  { id: "manager", label: "Manager", hint: "Manages all work, but not people or billing" },
  { id: "member", label: "Member", hint: "Creates and edits work" },
  { id: "viewer", label: "Viewer", hint: "Can read everything, but change nothing" },
] as const;
export type Role = (typeof ROLES)[number]["id"];

export const KNOWLEDGE_CATEGORIES = [
  { id: "business_model", label: "Business model" },
  { id: "products", label: "Products and services" },
  { id: "revenue_model", label: "Revenue model" },
  { id: "audience", label: "Target audience" },
  { id: "segments", label: "Customer segments" },
  { id: "positioning", label: "Positioning" },
  { id: "brand", label: "Brand" },
  { id: "competitors", label: "Competitors" },
  { id: "acquisition", label: "Acquisition channels" },
  { id: "funnel", label: "Conversion funnel" },
  { id: "pricing", label: "Pricing" },
  { id: "customer_journey", label: "Customer journey" },
  { id: "retention", label: "Retention" },
  { id: "goals", label: "Goals" },
  { id: "performance", label: "Performance" },
  { id: "constraints", label: "Constraints" },
  { id: "other", label: "Other" },
] as const;
export type KnowledgeCategory = (typeof KNOWLEDGE_CATEGORIES)[number]["id"];
export type KnowledgeEvidence = "verified" | "reported" | "observed" | "estimate" | "hypothesis" | "recommendation";

export type KnowledgeItem = {
  id: string;
  category: KnowledgeCategory;
  statement: string;
  evidence: KnowledgeEvidence;
  confidence: "low" | "medium" | "high";
  source_type: "website" | "document" | "csv" | "integration" | "manual" | "conversation" | "decision" | "audit" | "metric" | "profile";
  source_label: string;
  source_ref: string;
  observed_at: string;
  status: "active" | "outdated" | "rejected";
};

export type Decision = {
  id: string;
  title: string;
  decision: string;
  rationale: string;
  status: "active" | "revisit" | "reversed";
  thread_id: string | null;
  revisit_on: string | null;
  created_at: string;
};

export type Experiment = {
  id: string;
  title: string;
  problem: string;
  hypothesis: string;
  proposed_change: string;
  expected_impact: string;
  confidence: "low" | "medium" | "high";
  measurement: string;
  metric_id: string | null;
  status: "idea" | "planned" | "running" | "completed" | "abandoned";
  start_date: string | null;
  end_date: string | null;
  baseline_value: number | null;
  result_value: number | null;
  sample_notes: string;
  outcome: "improved" | "worse" | "inconclusive" | null;
  result_summary: string;
  source_module: string;
  created_at: string;
};

export type BrandProfile = {
  voice: string;
  tone_do: string[];
  tone_dont: string[];
  words_to_use: string[];
  words_to_avoid: string[];
  guidelines: string;
};

export type Persona = {
  id: string;
  name: string;
  description: string;
  goals: string;
  frustrations: string;
  where_they_are: string;
  evidence: "verified" | "reported" | "estimate" | "hypothesis";
};

export type ActivityRow = { id: string; actor_label: string; action: string; summary: string; href: string | null; created_at: string };
export type CommentRow = { id: string; author_id: string | null; author_label: string; body: string; created_at: string };

/** Injected into AI context, so advice speaks to how each kind of business actually works. */
export const MODEL_PLAYBOOKS: Record<BusinessModel, string> = {
  saas: "Recurring revenue. Focus on activation, retention and churn, expansion revenue, CAC against LTV, and funnel conversion from visit to trial to paid.",
  ecommerce: "Revenue per order and repeat buying. Focus on conversion rate, average order value, cart abandonment, repeat purchase rate, product performance and margin where known.",
  digital_products: "One-time sales with low delivery cost. Focus on sales-page conversion, refunds, upsells, audience or list growth, and repeat purchases.",
  agency: "Client work with limited capacity. Focus on lead generation, pipeline, proposal conversion, client retention, revenue per client and service profitability.",
  creator: "Audience first, then monetization. Focus on audience growth, engagement, content performance, offer conversion, and membership or product revenue.",
  consulting: "Expertise sold by time or package. Focus on lead conversion, booking conversion, client lifetime value, utilization and retention.",
  services: "Repeatable delivery. Focus on lead conversion, booking conversion, client lifetime value, utilization and retention.",
  startup: "Finding fit. Focus on learning speed, activation, early retention, and talking to customers rather than scaling channels.",
  other: "Work out how this business earns money first, then focus on the one or two numbers that drive it.",
};
