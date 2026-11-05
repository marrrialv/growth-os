import type { Metadata } from "next";
import { ForgotPasswordForm } from "@/components/app/password-forms";

export const metadata: Metadata = { title: "Reset your password" };

export default function ForgotPasswordPage() {
  return <ForgotPasswordForm />;
}
