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
} satisfies Record<string, MetricDef>;

export const ALL_METRICS: MetricDef[] = Object.values(M);

/** The metrics suggested first for each business model; every metric stays available. */
export const MODEL_METRICS: Record<BusinessModel, MetricDef[]> = {
  saas: [M.mrr, M.churn, M.visitors, M.conversion, M.cac, M.ltv],
  ecommerce: [M.revenue, M.sales, M.aov, M.conversion, M.visitors, M.cac],
  digital_products: [M.revenue, M.sales, M.subscribers, M.conversion, M.emailOpen, M.visitors],
  agency: [M.revenue, M.leads, M.conversion, M.cac, M.ltv, M.visitors],
  creator: [M.subscribers, M.revenue, M.emailOpen, M.emailClick, M.visitors, M.sales],
  consulting: [M.revenue, M.leads, M.conversion, M.visitors, M.emailOpen, M.ltv],
  services: [M.revenue, M.leads, M.conversion, M.visitors, M.churn, M.cac],
  startup: [M.leads, M.mrr, M.visitors, M.conversion, M.churn, M.cac],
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
  completed_at: string | null;
  created_at: string;
};

export type Project = { id: string; name: string; description: string; status: string; created_at: string };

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
};
export type MetricSnapshot = {
  id: string;
  metric_id: string;
  period_date: string;
  value: number;
  note: string;
  is_demo: boolean;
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
