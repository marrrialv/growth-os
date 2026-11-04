import type { Metadata } from "next";
import { AuthForm } from "@/components/app/auth-form";
import { isSupabaseConfigured } from "@/lib/env";

export const metadata: Metadata = { title: "Log in" };

export default function LoginPage() {
  return <AuthForm mode="login" localMode={!isSupabaseConfigured} />;
}
