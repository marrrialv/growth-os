import "server-only";
import { cookies } from "next/headers";
import { cache } from "react";
import { isSupabaseConfigured } from "@/lib/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { LOCAL_SESSION_COOKIE, verifySessionToken } from "./local";
import { getAdminDb } from "@/lib/db";

export type SessionUser = { id: string; email: string; fullName: string };

/** The signed-in user, verified against the auth server (Supabase) or the signed cookie (local mode). */
export const getSessionUser = cache(async (): Promise<SessionUser | null> => {
  if (isSupabaseConfigured) {
    const supabase = await createSupabaseServerClient();
    const { data } = await supabase.auth.getUser();
    if (!data.user) return null;
    return {
      id: data.user.id,
      email: data.user.email ?? "",
      fullName: (data.user.user_metadata?.full_name as string) ?? "",
    };
  }
  const cookieStore = await cookies();
  const userId = verifySessionToken(cookieStore.get(LOCAL_SESSION_COOKIE)?.value);
  if (!userId) return null;
  const profile = await getAdminDb().one<{ id: string; email: string; full_name: string }>("profiles", { id: userId });
  return profile ? { id: profile.id, email: profile.email, fullName: profile.full_name } : null;
});
