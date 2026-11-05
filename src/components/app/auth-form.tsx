"use client";

import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { startTransition, useActionState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { type AuthState, signIn, signUp } from "@/lib/actions/auth";

export function AuthForm({ mode, localMode, beginner, next }: { mode: "login" | "signup"; localMode: boolean; beginner?: boolean; next?: string }) {
  const [state, action, pending] = useActionState<AuthState, FormData>(mode === "login" ? signIn : signUp, {});
  return (
    <div>
      <h1 className="display text-[2.25rem]">{mode === "login" ? "Welcome back" : "Create your account"}</h1>
      <p className="text-muted-foreground mt-2 text-sm">
        {mode === "login" ? "Log in to your workspace." : beginner ? "No marketing experience needed. We'll tell you exactly where to start." : "Free to start. No credit card needed."}
      </p>
      <form
        action={action}
        // React clears a form after its action runs. Submitting this way keeps what people typed if there's an error.
        onSubmit={(event) => {
          event.preventDefault();
          const data = new FormData(event.currentTarget);
          startTransition(() => action(data));
        }}
        className="mt-7 space-y-3.5"
      >
        {beginner && <input type="hidden" name="path" value="beginner" />}
        {next && <input type="hidden" name="next" value={next} />}
        {mode === "signup" && (
          <div className="space-y-1.5">
            <label htmlFor="fullName" className="text-[0.8125rem] font-medium">Your name</label>
            <Input id="fullName" name="fullName" autoComplete="name" required />
          </div>
        )}
        <div className="space-y-1.5">
          <label htmlFor="email" className="text-[0.8125rem] font-medium">Email</label>
          <Input id="email" name="email" type="email" autoComplete="email" required />
        </div>
        <div className="space-y-1.5">
          <label htmlFor="password" className="text-[0.8125rem] font-medium">Password</label>
          <Input id="password" name="password" type="password" minLength={8} autoComplete={mode === "login" ? "current-password" : "new-password"} required />
          {mode === "signup" && <p className="text-muted-foreground text-xs">At least 8 characters.</p>}
          {mode === "login" && <Link href="/forgot-password" className="text-muted-foreground hover:text-foreground block text-xs transition-colors">Forgot your password?</Link>}
        </div>
        {mode === "signup" && (
          <label htmlFor="terms" className="flex items-start gap-2.5 text-[0.8125rem] leading-snug">
            <input id="terms" name="terms" type="checkbox" required className="accent-primary mt-0.5 size-4 shrink-0" />
            <span className="text-muted-foreground">
              I&apos;m 18 or over, and I agree to the <Link href="/terms" target="_blank" className="text-foreground underline underline-offset-2">Terms of Service</Link> and <Link href="/privacy" target="_blank" className="text-foreground underline underline-offset-2">Privacy Policy</Link>.
            </span>
          </label>
        )}
        <AnimatePresence>
          {state.error && (
            <motion.p initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} className="text-destructive text-[0.8125rem]" role="alert">
              {state.error}
            </motion.p>
          )}
          {state.message && (
            <motion.p initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} className="text-primary text-[0.8125rem]" role="status">
              {state.message}
            </motion.p>
          )}
        </AnimatePresence>
        <Button type="submit" size="lg" className="w-full" disabled={pending}>
          {pending ? "One moment…" : mode === "login" ? "Log in" : "Create account"}
        </Button>
      </form>
      <p className="text-muted-foreground mt-5 text-[0.8125rem]">
        {mode === "login" ? "New here? " : "Already have an account? "}
        <Link href={`${mode === "login" ? "/signup" : "/login"}${next ? `?next=${encodeURIComponent(next)}` : ""}`} className="text-foreground font-medium underline-offset-4 hover:underline">
          {mode === "login" ? "Create an account" : "Log in"}
        </Link>
      </p>
      {localMode && (
        <p className="bg-amber-soft text-amber-ink mt-6 rounded-lg px-3 py-2 text-xs leading-snug">
          Local mode: accounts stay on this computer in an embedded database. Configure Supabase for real authentication.
        </p>
      )}
    </div>
  );
}
