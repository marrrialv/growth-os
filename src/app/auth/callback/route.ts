import { NextResponse } from "next/server";
import { isSupabaseConfigured } from "@/lib/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/** Completes Supabase email confirmation by exchanging the code for a session. */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  if (code && isSupabaseConfigured) {
    const supabase = await createSupabaseServerClient();
    await supabase.auth.exchangeCodeForSession(code);
  }
  // Only ever redirect within this app.
  const next = url.searchParams.get("next");
  return NextResponse.redirect(new URL(next?.startsWith("/") && !next.startsWith("//") ? next : "/app", url.origin));
}
