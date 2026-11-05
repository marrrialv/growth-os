/** Client-safe list of integrations. "planned" ones have no working connection, and the UI says so. */

export type IntegrationStatus = "available" | "planned";

export type IntegrationDef = {
  id: string;
  name: string;
  category: "Revenue" | "Traffic" | "Search" | "Ecommerce" | "Advertising" | "Email" | "Sales" | "Workflow";
  description: string;
  status: IntegrationStatus;
  auth?: "api_key" | "oauth";
  /** Environment variables the app owner must set before this can be connected. */
  env?: string[];
  fields?: { key: string; label: string; placeholder: string; secret?: boolean; hint?: string }[];
  provides?: string[];
};

export const INTEGRATIONS: IntegrationDef[] = [
  {
    id: "stripe",
    name: "Stripe",
    category: "Revenue",
    description: "Import revenue, sales and monthly recurring revenue from your Stripe account.",
    status: "available",
    auth: "api_key",
    fields: [{ key: "api_key", label: "Restricted API key", placeholder: "rk_live_…", secret: true, hint: "In Stripe, create a restricted key with read access to Charges and Subscriptions. Don't use your secret key." }],
    provides: ["Revenue", "Sales", "MRR", "Active subscriptions"],
  },
  {
    id: "google_analytics",
    name: "Google Analytics",
    category: "Traffic",
    description: "Import sessions, users and conversions from a GA4 property.",
    status: "available",
    auth: "oauth",
    env: ["GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET"],
    fields: [{ key: "property_id", label: "GA4 property ID", placeholder: "123456789", hint: "Find it in GA4 under Admin, Property settings." }],
    provides: ["Website visitors", "Users", "Conversions"],
  },
  {
    id: "search_console",
    name: "Google Search Console",
    category: "Search",
    description: "Import clicks and impressions from Google Search.",
    status: "available",
    auth: "oauth",
    env: ["GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET"],
    fields: [{ key: "site_url", label: "Site", placeholder: "https://yoursite.com/", hint: "Exactly as it appears in Search Console, or sc-domain:yoursite.com." }],
    provides: ["Search clicks", "Search impressions"],
  },
  {
    id: "shopify",
    name: "Shopify",
    category: "Ecommerce",
    description: "Import revenue, orders and average order value from your store.",
    status: "available",
    auth: "oauth",
    env: ["SHOPIFY_CLIENT_ID", "SHOPIFY_CLIENT_SECRET"],
    fields: [{ key: "shop", label: "Store address", placeholder: "yourstore.myshopify.com" }],
    provides: ["Revenue", "Orders", "Average order value"],
  },
  { id: "google_ads", name: "Google Ads", category: "Advertising", description: "Campaign spend and results.", status: "planned" },
  { id: "meta_ads", name: "Meta Ads", category: "Advertising", description: "Campaign spend and results.", status: "planned" },
  { id: "mailchimp", name: "Mailchimp", category: "Email", description: "Email performance.", status: "planned" },
  { id: "klaviyo", name: "Klaviyo", category: "Email", description: "Email performance.", status: "planned" },
  { id: "hubspot", name: "HubSpot", category: "Sales", description: "Leads and pipeline.", status: "planned" },
  { id: "notion", name: "Notion", category: "Workflow", description: "Send plans and docs to Notion.", status: "planned" },
  { id: "slack", name: "Slack", category: "Workflow", description: "Get notifications in Slack.", status: "planned" },
];

export const integrationById = (id: string) => INTEGRATIONS.find((i) => i.id === id);
