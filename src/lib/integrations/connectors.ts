import "server-only";
import type { Credentials } from "./crypto";

/** One measured value from a connected service. */
export type MetricPoint = { key: string; label: string; unit: "number" | "currency" | "percent"; higherIsBetter: boolean; date: string; value: number };

export class ConnectorError extends Error {
  constructor(message: string, public needsReconnect = false) {
    super(message);
  }
}

const SHOP = /^[a-z0-9][a-z0-9-]*\.myshopify\.com$/;

/** Rejects anything that isn't a real Shopify store address, so tokens can't be sent to another host. */
export function normalizeShop(input: string) {
  const shop = input.trim().toLowerCase().replace(/^https?:\/\//, "").replace(/\/.*$/, "");
  if (!SHOP.test(shop)) throw new ConnectorError("Enter your store's .myshopify.com address.");
  return shop;
}

async function request<T>(url: string, init: RequestInit & { service: string }): Promise<T> {
  let response: Response;
  try {
    response = await fetch(url, { ...init, signal: AbortSignal.timeout(20_000) });
  } catch {
    throw new ConnectorError(`We couldn't reach ${init.service}. We'll try again later.`);
  }
  if (response.status === 401 || response.status === 403) throw new ConnectorError(`${init.service} refused access. Please reconnect it.`, true);
  if (response.status === 429) throw new ConnectorError(`${init.service} is rate limiting requests. We'll try again later.`);
  if (!response.ok) throw new ConnectorError(`${init.service} returned an error (${response.status}).`);
  return (await response.json()) as T;
}

const monthKey = (date: Date) => `${date.toISOString().slice(0, 7)}-01`;
const googleDate = (value: string) => `${value.slice(0, 4)}-${value.slice(4, 6)}-${value.slice(6, 8)}`;

// Stripe -------------------------------------------------------------------------

type StripeList<T> = { data: T[]; has_more: boolean };
type Charge = { id: string; amount: number; amount_refunded: number; created: number; currency: string; paid: boolean; status: string };
type StripeSub = { items: { data: { quantity?: number; price: { unit_amount: number | null; currency: string; recurring: { interval: string; interval_count: number } | null } }[] } };

async function stripeList<T extends { id?: string }>(path: string, key: string, maxPages = 10) {
  const all: T[] = [];
  let after = "";
  for (let page = 0; page < maxPages; page++) {
    const separator = path.includes("?") ? "&" : "?";
    const data = await request<StripeList<T>>(`https://api.stripe.com/v1/${path}${separator}limit=100${after ? `&starting_after=${after}` : ""}`, { service: "Stripe", headers: { Authorization: `Bearer ${key}` } });
    all.push(...data.data);
    if (!data.has_more || !data.data.length) return { items: all, truncated: false };
    after = String(data.data[data.data.length - 1].id);
  }
  return { items: all, truncated: true };
}

export async function fetchStripe(credentials: Credentials, now = new Date()): Promise<MetricPoint[]> {
  const since = Math.floor(new Date(now.getFullYear(), now.getMonth() - 5, 1).getTime() / 1000);
  const { items: charges } = await stripeList<Charge>(`charges?created[gte]=${since}`, credentials.api_key);
  const paid = charges.filter((c) => c.paid && c.status === "succeeded");

  // Amounts in different currencies can't be added up honestly, so this reports the main one.
  const byCurrency = new Map<string, number>();
  for (const c of paid) byCurrency.set(c.currency, (byCurrency.get(c.currency) ?? 0) + 1);
  const currency = [...byCurrency.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? "usd";

  const months = new Map<string, { revenue: number; sales: number }>();
  for (const c of paid.filter((p) => p.currency === currency)) {
    const key = monthKey(new Date(c.created * 1000));
    const entry = months.get(key) ?? { revenue: 0, sales: 0 };
    entry.revenue += (c.amount - c.amount_refunded) / 100;
    entry.sales += 1;
    months.set(key, entry);
  }
  const points: MetricPoint[] = [...months.entries()].flatMap(([date, m]) => [
    { key: "stripe_revenue", label: `Revenue (Stripe, ${currency.toUpperCase()})`, unit: "currency" as const, higherIsBetter: true, date, value: Math.round(m.revenue * 100) / 100 },
    { key: "stripe_sales", label: "Sales (Stripe)", unit: "number" as const, higherIsBetter: true, date, value: m.sales },
  ]);

  const { items: subscriptions } = await stripeList<StripeSub & { id: string }>("subscriptions?status=active", credentials.api_key);
  let mrr = 0;
  for (const sub of subscriptions) {
    for (const item of sub.items.data) {
      const { unit_amount: amount, recurring, currency: itemCurrency } = item.price;
      if (!amount || !recurring || itemCurrency !== currency) continue;
      const monthly = recurring.interval === "year" ? 1 / 12 : recurring.interval === "week" ? 52 / 12 : recurring.interval === "day" ? 365 / 12 : 1;
      mrr += ((amount / 100) * (item.quantity ?? 1) * monthly) / recurring.interval_count;
    }
  }
  const today = now.toISOString().slice(0, 10);
  if (subscriptions.length) {
    points.push(
      { key: "stripe_mrr", label: `MRR (Stripe, ${currency.toUpperCase()})`, unit: "currency", higherIsBetter: true, date: today, value: Math.round(mrr * 100) / 100 },
      { key: "stripe_active_subscriptions", label: "Active subscriptions (Stripe)", unit: "number", higherIsBetter: true, date: today, value: subscriptions.length },
    );
  }
  return points;
}

// Google -------------------------------------------------------------------------

export function isTokenExpired(credentials: Credentials, now = Date.now()) {
  return Boolean(credentials.expires_at) && Number(credentials.expires_at) - 60_000 < now;
}

/** Exchanges a refresh token for a fresh access token. Returns updated credentials to store. */
export async function refreshGoogleToken(credentials: Credentials): Promise<Credentials> {
  if (!credentials.refresh_token) throw new ConnectorError("This connection has expired. Please reconnect it.", true);
  let data: { access_token: string; expires_in: number };
  try {
    data = await request("https://oauth2.googleapis.com/token", {
      service: "Google",
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "refresh_token",
        refresh_token: credentials.refresh_token,
        client_id: process.env.GOOGLE_CLIENT_ID ?? "",
        client_secret: process.env.GOOGLE_CLIENT_SECRET ?? "",
      }),
    });
  } catch (error) {
    if (error instanceof ConnectorError && /error \(400\)/.test(error.message)) throw new ConnectorError("Google access was revoked. Please reconnect it.", true);
    throw error;
  }
  return { ...credentials, access_token: data.access_token, expires_at: String(Date.now() + data.expires_in * 1000) };
}

type GaReport = { rows?: { dimensionValues: { value: string }[]; metricValues: { value: string }[] }[] };

export async function fetchGoogleAnalytics(credentials: Credentials): Promise<MetricPoint[]> {
  const property = credentials.property_id.replace(/\D/g, "");
  if (!property) throw new ConnectorError("Enter your numeric GA4 property ID.");
  const data = await request<GaReport>(`https://analyticsdata.googleapis.com/v1beta/properties/${property}:runReport`, {
    service: "Google Analytics",
    method: "POST",
    headers: { Authorization: `Bearer ${credentials.access_token}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      dateRanges: [{ startDate: "30daysAgo", endDate: "yesterday" }],
      dimensions: [{ name: "date" }],
      metrics: [{ name: "sessions" }, { name: "activeUsers" }, { name: "keyEvents" }],
    }),
  });
  return (data.rows ?? []).flatMap((row) => {
    const date = googleDate(row.dimensionValues[0].value);
    const [sessions, users, keyEvents] = row.metricValues.map((m) => Number(m.value));
    return [
      { key: "ga_sessions", label: "Sessions (Google Analytics)", unit: "number" as const, higherIsBetter: true, date, value: sessions },
      { key: "ga_users", label: "Active users (Google Analytics)", unit: "number" as const, higherIsBetter: true, date, value: users },
      { key: "ga_key_events", label: "Key events (Google Analytics)", unit: "number" as const, higherIsBetter: true, date, value: keyEvents },
    ];
  });
}

type GscReport = { rows?: { keys: string[]; clicks: number; impressions: number }[] };

export async function fetchSearchConsole(credentials: Credentials, now = new Date()): Promise<MetricPoint[]> {
  const iso = (d: Date) => d.toISOString().slice(0, 10);
  const data = await request<GscReport>(`https://www.googleapis.com/webmasters/v3/sites/${encodeURIComponent(credentials.site_url)}/searchAnalytics/query`, {
    service: "Search Console",
    method: "POST",
    headers: { Authorization: `Bearer ${credentials.access_token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ startDate: iso(new Date(now.getTime() - 33 * 86400_000)), endDate: iso(new Date(now.getTime() - 3 * 86400_000)), dimensions: ["date"] }),
  });
  return (data.rows ?? []).flatMap((row) => [
    { key: "gsc_clicks", label: "Search clicks (Search Console)", unit: "number" as const, higherIsBetter: true, date: row.keys[0], value: row.clicks },
    { key: "gsc_impressions", label: "Search impressions (Search Console)", unit: "number" as const, higherIsBetter: true, date: row.keys[0], value: row.impressions },
  ]);
}

// Shopify ------------------------------------------------------------------------

type ShopifyOrders = { orders: { created_at: string; total_price: string; financial_status: string; currency: string }[] };

export async function fetchShopify(credentials: Credentials, now = new Date()): Promise<MetricPoint[]> {
  const shop = normalizeShop(credentials.shop);
  const since = new Date(now.getFullYear(), now.getMonth() - 5, 1).toISOString();
  const data = await request<ShopifyOrders>(`https://${shop}/admin/api/2025-01/orders.json?status=any&limit=250&created_at_min=${encodeURIComponent(since)}&fields=created_at,total_price,financial_status,currency`, {
    service: "Shopify",
    headers: { "X-Shopify-Access-Token": credentials.access_token },
  });
  const months = new Map<string, { revenue: number; orders: number }>();
  for (const order of data.orders.filter((o) => ["paid", "partially_refunded"].includes(o.financial_status))) {
    const key = monthKey(new Date(order.created_at));
    const entry = months.get(key) ?? { revenue: 0, orders: 0 };
    entry.revenue += Number(order.total_price);
    entry.orders += 1;
    months.set(key, entry);
  }
  return [...months.entries()].flatMap(([date, m]) => [
    { key: "shopify_revenue", label: "Revenue (Shopify)", unit: "currency" as const, higherIsBetter: true, date, value: Math.round(m.revenue * 100) / 100 },
    { key: "shopify_orders", label: "Orders (Shopify)", unit: "number" as const, higherIsBetter: true, date, value: m.orders },
    { key: "shopify_aov", label: "Average order value (Shopify)", unit: "currency" as const, higherIsBetter: true, date, value: Math.round((m.revenue / m.orders) * 100) / 100 },
  ]);
}

export const CONNECTORS: Record<string, (credentials: Credentials) => Promise<MetricPoint[]>> = {
  stripe: fetchStripe,
  google_analytics: fetchGoogleAnalytics,
  search_console: fetchSearchConsole,
  shopify: fetchShopify,
};
