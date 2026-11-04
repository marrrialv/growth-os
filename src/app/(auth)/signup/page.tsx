import type { Metadata } from "next";
import { AuthForm } from "@/components/app/auth-form";
import { isSupabaseConfigured } from "@/lib/env";

export const metadata: Metadata = { title: "Create your account" };

export default function SignupPage() {
  return <AuthForm mode="signup" localMode={!isSupabaseConfigured} />;
}
