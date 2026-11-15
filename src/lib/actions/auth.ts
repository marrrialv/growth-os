"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getAdminDb } from "@/lib/db";
import { isSupabaseConfigured, publicEnv } from "@/lib/env";
import { sendEmail, welcomeEmail } from "@/lib/email";
import { LEGAL } from "@/lib/legal";
import { allowRequest, clientIp } from "@/lib/rate-limit";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { LOCAL_SESSION_COOKIE, createSessionToken, localSignIn, localSignUp } from "@/lib/auth/local";

export type AuthState = { error?: string; message?: string };

const Credentials = z.object({
  email: z.string().trim().toLowerCase().email("Enter a valid email address."),
  password: z.string().min(8, "Use at least 8 characters.").max(200),
});

/** Only internal invitation links may be returned to, so this can't become an open redirect. */
function safeNext(value: FormDataEntryValue | null) {
  const next = typeof value === "string" ? value : "";
  return /^\/invite\/[\w-]{20,200}$/.test(next) ? next : null;
}

async function recordTermsAcceptance(userId: string) {
  await getAdminDb().update("profiles", { id: userId }, { terms_version: LEGAL.termsVersion, terms_accepted_at: new Date().toISOString() });
}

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
  const ip = await clientIp();
  if (!(await allowRequest(`login:ip:${ip}`, 30, 900)) || !(await allowRequest(`login:email:${email}`, 8, 900))) {
    return { error: "Too many attempts. Please wait a few minutes and try again." };
  }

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
  redirect(safeNext(form.get("next")) ?? (start?.startsWith("/app") ? start : "/app"));
}

export async function signUp(_prev: AuthState, form: FormData): Promise<AuthState> {
  const parsed = Credentials.extend({ fullName: z.string().trim().min(1, "Enter your name.").max(120) }).safeParse({
    email: form.get("email"),
    password: form.get("password"),
    fullName: form.get("fullName"),
  });
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  // Checked here as well as in the form, because a browser check can be skipped.
  if (form.get("terms") !== "on") return { error: "Please accept the Terms of Service to create your account." };
  const { email, password, fullName } = parsed.data;
  if (!(await allowRequest(`signup:ip:${await clientIp()}`, 10, 3600))) {
    return { error: "Too many attempts. Please wait a while and try again." };
  }

  if (isSupabaseConfigured) {
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: { data: { full_name: fullName }, emailRedirectTo: `${publicEnv.appUrl}/auth/callback${safeNext(form.get("next")) ? `?next=${encodeURIComponent(safeNext(form.get("next"))!)}` : ""}` },
    });
    if (error) return { error: "We couldn't create that account. Try a different email or log in." };
    if (data.user) await recordTermsAcceptance(data.user.id);
    // Supabase answers the same way for an address that's already registered, and sends nothing,
    // so the message covers both cases without saying which one it is.
    if (!data.session) return { message: "Check your email to confirm your account, then log in. If you already have an account with this email, no email is sent: log in instead, or reset your password." };
  } else {
    const result = await localSignUp(email, password, fullName);
    if ("error" in result) return { error: result.error };
    await recordTermsAcceptance(result.userId);
    await setLocalSession(result.userId);
  }
  await sendEmail({ to: email, ...welcomeEmail(fullName) });
  redirect(safeNext(form.get("next")) ?? (form.get("path") === "beginner" ? "/onboarding?path=beginner" : "/onboarding"));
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

/** Sends a reset link. The response is the same whether or not the account exists. */
export async function requestPasswordReset(_prev: AuthState, form: FormData): Promise<AuthState> {
  const parsed = z.string().trim().toLowerCase().email("Enter a valid email address.").safeParse(form.get("email"));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  if (!(await allowRequest(`reset:${await clientIp()}`, 5, 900))) return { error: "Too many attempts. Please wait a few minutes." };
  if (!isSupabaseConfigured) {
    return { error: "Password reset needs Supabase. In local mode, create a new local account instead." };
  }
  const supabase = await createSupabaseServerClient();
  await supabase.auth.resetPasswordForEmail(parsed.data, { redirectTo: `${publicEnv.appUrl}/auth/callback?next=/reset-password` });
  return { message: "If that email has an account, a reset link is on its way." };
}

export async function completePasswordReset(_prev: AuthState, form: FormData): Promise<AuthState> {
  const parsed = z.string().min(8, "Use at least 8 characters.").max(200).safeParse(form.get("password"));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  if (!isSupabaseConfigured) return { error: "Password reset needs Supabase." };
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.updateUser({ password: parsed.data });
  if (error) return { error: "That link has expired. Please request a new one." };
  redirect("/app");
}
