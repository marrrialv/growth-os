"use client";

import Link from "next/link";
import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { type AuthState, completePasswordReset, requestPasswordReset } from "@/lib/actions/auth";

function Status({ state }: { state: AuthState }) {
  if (state.error) return <p className="text-destructive text-[0.8125rem]" role="alert">{state.error}</p>;
  if (state.message) return <p className="text-primary text-[0.8125rem]" role="status">{state.message}</p>;
  return null;
}

export function ForgotPasswordForm() {
  const [state, action, pending] = useActionState<AuthState, FormData>(requestPasswordReset, {});
  return (
    <div>
      <h1 className="display text-[2.25rem]">Reset your password</h1>
      <p className="text-muted-foreground mt-2 text-sm">Enter your email and we&apos;ll send a link to choose a new one.</p>
      <form action={action} className="mt-7 space-y-3.5">
        <div className="space-y-1.5">
          <label htmlFor="email" className="text-[0.8125rem] font-medium">Email</label>
          <Input id="email" name="email" type="email" autoComplete="email" required />
        </div>
        <Status state={state} />
        <Button type="submit" size="lg" className="w-full" disabled={pending}>{pending ? "One moment…" : "Send reset link"}</Button>
      </form>
      <p className="text-muted-foreground mt-5 text-[0.8125rem]"><Link href="/login" className="text-foreground font-medium underline-offset-4 hover:underline">Back to log in</Link></p>
    </div>
  );
}

export function ResetPasswordForm() {
  const [state, action, pending] = useActionState<AuthState, FormData>(completePasswordReset, {});
  return (
    <div>
      <h1 className="display text-[2.25rem]">Choose a new password</h1>
      <form action={action} className="mt-7 space-y-3.5">
        <div className="space-y-1.5">
          <label htmlFor="password" className="text-[0.8125rem] font-medium">New password</label>
          <Input id="password" name="password" type="password" minLength={8} autoComplete="new-password" required />
          <p className="text-muted-foreground text-xs">At least 8 characters.</p>
        </div>
        <Status state={state} />
        <Button type="submit" size="lg" className="w-full" disabled={pending}>{pending ? "Saving…" : "Save password"}</Button>
      </form>
    </div>
  );
}
