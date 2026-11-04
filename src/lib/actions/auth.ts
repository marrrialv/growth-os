"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getAdminDb } from "@/lib/db";
import { isSupabaseConfigured, publicEnv } from "@/lib/env";
import { sendEmail, welcomeEmail } from "@/lib/email";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { LOCAL_SESSION_COOKIE, createSessionToken, localSignIn, localSignUp } from "@/lib/auth/local";

export type AuthState = { error?: string; message?: string };

const Credentials = z.object({
  email: z.string().trim().toLowerCase().email("Enter a valid email address."),
  password: z.string().min(8, "Use at least 8 characters.").max(200),
});

async function setLocalSession(userId: string) {
  const { token, maxAge } = createSessionToken(userId);
  (await cookies()).set(LOCAL_SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge,
  });
}

export async function signIn(_prev: AuthState, form: FormData): Promise<AuthState> {
  const parsed = Credentials.safeParse({ email: form.get("email"), password: form.get("password") });
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const { email, password } = parsed.data;

  let userId: string;
  if (isSupabaseConfigured) {
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error || !data.user) return { error: "Incorrect email or password." };
    userId = data.user.id;
  } else {
    const result = await localSignIn(email, password);
    if ("error" in result) return { error: result.error };
    await setLocalSession(result.userId);
    userId = result.userId;
  }
  const profile = await getAdminDb().one<{ preferences: { startPage?: string } }>("profiles", { id: userId });
  const start = profile?.preferences?.startPage;
  // Only ever an internal path, validated when saved and checked again here.
  redirect(start?.startsWith("/app") ? start : "/app");
}

export async function signUp(_prev: AuthState, form: FormData): Promise<AuthState> {
  const parsed = Credentials.extend({ fullName: z.string().trim().min(1, "Enter your name.").max(120) }).safeParse({
    email: form.get("email"),
    password: form.get("password"),
    fullName: form.get("fullName"),
  });
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const { email, password, fullName } = parsed.data;

  if (isSupabaseConfigured) {
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: { data: { full_name: fullName }, emailRedirectTo: `${publicEnv.appUrl}/auth/callback` },
    });
    if (error) return { error: "We couldn't create that account. Try a different email or log in." };
    if (!data.session) return { message: "Check your email to confirm your account, then log in." };
  } else {
    const result = await localSignUp(email, password, fullName);
    if ("error" in result) return { error: result.error };
    await setLocalSession(result.userId);
  }
  await sendEmail({ to: email, ...welcomeEmail(fullName) });
  redirect(form.get("path") === "beginner" ? "/onboarding?path=beginner" : "/onboarding");
}

export async function signOut() {
  if (isSupabaseConfigured) {
    const supabase = await createSupabaseServerClient();
    await supabase.auth.signOut();
  } else {
    (await cookies()).delete(LOCAL_SESSION_COOKIE);
  }
  redirect("/");
}
