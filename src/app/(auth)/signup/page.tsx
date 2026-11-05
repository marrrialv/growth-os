import type { Metadata } from "next";
import { AuthForm } from "@/components/app/auth-form";
import { isSupabaseConfigured } from "@/lib/env";

export const metadata: Metadata = { title: "Create your account" };

export default async function SignupPage({ searchParams }: { searchParams: Promise<{ path?: string; next?: string }> }) {
  const { path, next } = await searchParams;
  return <AuthForm mode="signup" localMode={!isSupabaseConfigured} beginner={path === "beginner"} next={next} />;
}
