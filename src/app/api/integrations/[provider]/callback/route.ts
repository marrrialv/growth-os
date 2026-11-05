import { createHmac, timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { getAdminDb } from "@/lib/db";
import { publicEnv } from "@/lib/env";
import { integrationById } from "@/lib/integrations/catalog";
import { normalizeShop } from "@/lib/integrations/connectors";
import { verifyState, type Credentials } from "@/lib/integrations/crypto";
import { storeCredentials, syncIntegration } from "@/lib/integrations/sync";
import { loadWorkspaceContext } from "@/lib/workspace";

function validShopifyHmac(url: URL) {
  const params = new URLSearchParams(url.search);
  const given = params.get("hmac") ?? "";
  params.delete("hmac");
  const message = [...params.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) => `${k}=${v}`).join("&");
  const expected = createHmac("sha256", process.env.SHOPIFY_CLIENT_SECRET ?? "").update(message).digest("hex");
  return given.length === expected.length && timingSafeEqual(Buffer.from(given), Buffer.from(expected));
}

/** Finishes an OAuth connection. State must be ours, unexpired, and match the signed-in user and workspace. */
export async function GET(request: Request, { params }: { params: Promise<{ provider: string }> }) {
  const { provider } = await params;
  const back = (query: string) => NextResponse.redirect(new URL(`/app/integrations?${query}`, publicEnv.appUrl));
  const fail = (message: string) => back(`error=${encodeURIComponent(message)}`);

  const url = new URL(request.url);
  const state = verifyState(url.searchParams.get("state") ?? "");
  const definition = integrationById(provider);
  if (!state || state.provider !== provider || !definition) return fail("That connection attempt expired. Please try again.");
  if (url.searchParams.get("error")) return fail(`${definition.name} didn't grant access.`);

  const ctx = await loadWorkspaceContext();
  if (ctx === "no-user" || ctx === "no-workspace" || ctx.user.id !== state.user || ctx.workspace.id !== state.workspace || !["owner", "admin"].includes(ctx.role)) {
    return fail("Please finish connecting from the same account and workspace you started in.");
  }

  const code = url.searchParams.get("code") ?? "";
  if (!code) return fail("No authorization came back. Please try again.");
  const redirectUri = `${publicEnv.appUrl}/api/integrations/${provider}/callback`;

  let credentials: Credentials;
  let accountLabel = "";
  try {
    if (provider === "shopify") {
      const shop = normalizeShop(state.shop);
      if (normalizeShop(url.searchParams.get("shop") ?? "") !== shop || !validShopifyHmac(url)) return fail("That response couldn't be verified.");
      const response = await fetch(`https://${shop}/admin/oauth/access_token`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ client_id: process.env.SHOPIFY_CLIENT_ID, client_secret: process.env.SHOPIFY_CLIENT_SECRET, code }),
      });
      if (!response.ok) return fail("Shopify didn't accept the connection.");
      const data = (await response.json()) as { access_token: string };
      credentials = { access_token: data.access_token, shop };
      accountLabel = shop;
    } else {
      const response = await fetch("https://oauth2.googleapis.com/token", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({ code, client_id: process.env.GOOGLE_CLIENT_ID ?? "", client_secret: process.env.GOOGLE_CLIENT_SECRET ?? "", redirect_uri: redirectUri, grant_type: "authorization_code" }),
      });
      if (!response.ok) return fail("Google didn't accept the connection.");
      const data = (await response.json()) as { access_token: string; refresh_token?: string; expires_in: number };
      credentials = { access_token: data.access_token, refresh_token: data.refresh_token ?? "", expires_at: String(Date.now() + data.expires_in * 1000) };
      if (provider === "google_analytics") {
        credentials.property_id = state.property_id;
        accountLabel = `Property ${state.property_id}`;
      } else {
        credentials.site_url = state.site_url;
        accountLabel = state.site_url;
      }
    }
  } catch {
    return fail(`We couldn't reach ${definition.name}. Please try again.`);
  }

  const [integration] = await getAdminDb().upsert<{ id: string; workspace_id: string; provider: string; status: string; last_sync_at: string | null }>("integrations", {
    workspace_id: ctx.workspace.id,
    provider,
    status: "connected",
    account_label: accountLabel,
    connected_by: ctx.user.id,
    last_error: "",
  }, "workspace_id,provider");
  await storeCredentials(integration.id, credentials);
  await syncIntegration(integration).catch(() => {});
  return back(`connected=${provider}`);
}
