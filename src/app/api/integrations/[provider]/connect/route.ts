import { NextResponse } from "next/server";
import { publicEnv } from "@/lib/env";
import { integrationById } from "@/lib/integrations/catalog";
import { ConnectorError, normalizeShop } from "@/lib/integrations/connectors";
import { signState } from "@/lib/integrations/crypto";
import { loadWorkspaceContext } from "@/lib/workspace";

const GOOGLE_SCOPES: Record<string, string> = {
  google_analytics: "https://www.googleapis.com/auth/analytics.readonly",
  search_console: "https://www.googleapis.com/auth/webmasters.readonly",
};

/** Starts an OAuth connection. Scopes are read-only: Growth OS can't change anything in these services. */
export async function GET(request: Request, { params }: { params: Promise<{ provider: string }> }) {
  const { provider } = await params;
  const back = (message: string) => NextResponse.redirect(new URL(`/app/integrations?error=${encodeURIComponent(message)}`, publicEnv.appUrl));
  const ctx = await loadWorkspaceContext();
  if (ctx === "no-user" || ctx === "no-workspace") return NextResponse.redirect(new URL("/login", publicEnv.appUrl));
  if (!["owner", "admin"].includes(ctx.role)) return back("Only owners and admins can connect integrations.");

  const definition = integrationById(provider);
  if (!definition || definition.auth !== "oauth" || definition.status !== "available") return back("That integration can't be connected.");
  if (definition.env?.some((name) => !process.env[name])) return back(`${definition.name} isn't configured on this server yet.`);

  const url = new URL(request.url);
  const field = (key: string) => url.searchParams.get(key)?.trim().slice(0, 300) ?? "";
  const redirectUri = `${publicEnv.appUrl}/api/integrations/${provider}/callback`;

  if (provider === "shopify") {
    let shop: string;
    try {
      shop = normalizeShop(field("shop"));
    } catch (error) {
      return back((error as ConnectorError).message);
    }
    const state = signState({ provider, workspace: ctx.workspace.id, user: ctx.user.id, shop });
    const target = new URL(`https://${shop}/admin/oauth/authorize`);
    target.searchParams.set("client_id", process.env.SHOPIFY_CLIENT_ID!);
    target.searchParams.set("scope", "read_orders");
    target.searchParams.set("redirect_uri", redirectUri);
    target.searchParams.set("state", state);
    return NextResponse.redirect(target);
  }

  const fields: Record<string, string> = provider === "google_analytics" ? { property_id: field("property_id") } : { site_url: field("site_url") };
  if (!Object.values(fields)[0]) return back("Fill in the details first.");
  const state = signState({ provider, workspace: ctx.workspace.id, user: ctx.user.id, ...fields });
  const target = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  target.searchParams.set("client_id", process.env.GOOGLE_CLIENT_ID!);
  target.searchParams.set("redirect_uri", redirectUri);
  target.searchParams.set("response_type", "code");
  target.searchParams.set("access_type", "offline");
  target.searchParams.set("prompt", "consent");
  target.searchParams.set("scope", GOOGLE_SCOPES[provider]);
  target.searchParams.set("state", state);
  return NextResponse.redirect(target);
}
