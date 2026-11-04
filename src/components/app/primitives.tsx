"use client";

import { AnimatePresence, motion } from "motion/react";
import { AlertCircle, Check, Copy, Info, Loader2, Lock } from "lucide-react";
import Link from "next/link";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Sprout } from "@/components/sprout";
import { Button, buttonVariants } from "@/components/ui/button";
import type { WorkflowState } from "@/lib/ai/client";
import { cn, timeAgo } from "@/lib/utils";

/** Relative times can differ between server render and hydration by design. */
export function TimeAgo({ date }: { date: string }) {
  return <span suppressHydrationWarning>{timeAgo(date)}</span>;
}

export function PageHeader({ title, description, actions }: { title: string; description?: string; actions?: React.ReactNode }) {
  return (
    <div className="mb-7 flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
      <div className="min-w-0">
        <h1 className="page-title">{title}</h1>
        {description && <p className="text-muted-foreground mt-1 max-w-2xl text-sm leading-relaxed">{description}</p>}
      </div>
      {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function EmptyState({
  icon: Icon,
  title,
  body,
  action,
  className,
}: {
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  body: string;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-col items-center rounded-xl border border-dashed px-6 py-14 text-center", className)}>
      <span className="relative">
        <Sprout size={58} mood="think" className="float-slow" />
        <span className="bg-card text-muted-foreground absolute -right-3 -bottom-1 flex size-7 items-center justify-center rounded-lg border">
          <Icon className="size-3.5" />
        </span>
      </span>
      <p className="font-display mt-4 text-lg font-semibold tracking-tight">{title}</p>
      <p className="text-muted-foreground mt-1 max-w-sm text-[0.8125rem] leading-relaxed">{body}</p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

const EVIDENCE: Record<string, { label: string; className: string; tip: string }> = {
  verified: { label: "Verified", className: "bg-forest-soft text-forest-ink", tip: "Observed directly on the website or in your numbers" },
  observed: { label: "Observed", className: "bg-forest-soft text-forest-ink", tip: "Stated on the public pages that were read" },
  reported: { label: "Reported", className: "bg-slate-soft text-slate-ink", tip: "Something you told Growth OS, not independently checked" },
  assumption: { label: "Assumption", className: "bg-amber-soft text-amber-ink", tip: "A reasonable inference that hasn't been confirmed" },
  inferred: { label: "Inferred", className: "bg-amber-soft text-amber-ink", tip: "An interpretation of what the public pages say" },
  hypothesis: { label: "Hypothesis", className: "bg-clay-soft text-clay-ink", tip: "An idea to test, not a known fact" },
  unavailable: { label: "Unavailable", className: "bg-muted text-muted-foreground", tip: "No public evidence was found" },
};

export function EvidenceBadge({ level }: { level: string }) {
  const e = EVIDENCE[level] ?? EVIDENCE.assumption;
  return (
    <span title={e.tip} className={cn("inline-flex shrink-0 rounded-md px-1.5 py-0.5 text-[0.6875rem] leading-4 font-medium", e.className)}>
      {e.label}
    </span>
  );
}

const PRIORITY: Record<string, string> = {
  urgent: "bg-clay-soft text-clay-ink",
  high: "bg-amber-soft text-amber-ink",
  medium: "bg-slate-soft text-slate-ink",
  low: "bg-muted text-muted-foreground",
};

export function PriorityBadge({ priority }: { priority: string }) {
  return (
    <span className={cn("inline-flex rounded-md px-1.5 py-0.5 text-[0.6875rem] leading-4 font-medium capitalize", PRIORITY[priority] ?? PRIORITY.medium)}>
      {priority}
    </span>
  );
}

/** Shown on anything produced without an AI provider, so templates can't be mistaken for analysis. */
export function PreviewBanner({ show = true }: { show?: boolean }) {
  if (!show) return null;
  return (
    <div className="bg-amber-soft text-amber-ink mb-4 flex gap-2.5 rounded-lg px-3.5 py-2.5 text-[0.8125rem] leading-snug" role="note">
      <Info className="mt-0.5 size-4 shrink-0" />
      <span>
        <strong className="font-medium">Development preview, not AI analysis.</strong> No ANTHROPIC_API_KEY is configured, so this was built from
        direct page checks and templates. No credits were used.
      </span>
    </div>
  );
}

export function ErrorNote({ message, code, onRetry }: { message: string; code?: string | null; onRetry?: () => void }) {
  const upgrade = code === "plan_required" || code === "credit_limit";
  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      className="bg-clay-soft text-clay-ink flex flex-wrap items-start gap-2.5 rounded-lg px-3.5 py-3 text-[0.8125rem] leading-snug"
      role="alert"
    >
      <AlertCircle className="mt-0.5 size-4 shrink-0" />
      <span className="min-w-0 flex-1">{message}</span>
      {upgrade && (
        <Link href="/app/settings?tab=subscription" className="font-medium underline underline-offset-2">
          View plans
        </Link>
      )}
      {onRetry && !upgrade && (
        <button onClick={onRetry} className="font-medium underline underline-offset-2">
          Try again
        </button>
      )}
    </motion.div>
  );
}

/** Real stages streamed from the server, shown as a growing checklist. */
export function WorkflowProgress({ state, title }: { state: WorkflowState; title?: string }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -6 }}
      className="panel relative overflow-hidden p-5"
      role="status"
      aria-live="polite"
    >
      <div className="flex items-center gap-3">
        <motion.span animate={{ y: [0, -5, 0], rotate: [0, -3, 3, 0] }} transition={{ repeat: Infinity, duration: 1.6, ease: "easeInOut" }}>
          <Sprout size={40} mood="think" />
        </motion.span>
        <p className="font-display text-base font-semibold tracking-tight">{title ?? "Working on it"}</p>
      </div>
      <ul className="mt-4 space-y-2.5">
        <AnimatePresence initial={false}>
          {state.stagesSeen.map((label) => {
            const current = label === state.stageLabel;
            return (
              <motion.li
                key={label}
                layout
                initial={{ opacity: 0, x: -6 }}
                animate={{ opacity: 1, x: 0 }}
                className={cn("flex items-center gap-2.5 text-[0.8125rem]", !current && "text-muted-foreground")}
              >
                {current ? <Loader2 className="text-primary size-3.5 animate-spin" /> : <Check className="text-primary size-3.5" />}
                {label}
              </motion.li>
            );
          })}
        </AnimatePresence>
      </ul>
      <div className="scan-line bg-primary pointer-events-none absolute inset-x-0 h-px shadow-[0_0_18px_4px_rgb(184,242,78,0.45)]" aria-hidden />
      <div className="mt-5 space-y-2" aria-hidden>
        <div className="shimmer h-2.5 w-full rounded" />
        <div className="shimmer h-2.5 w-4/5 rounded" />
        <div className="shimmer h-2.5 w-3/5 rounded" />
      </div>
    </motion.div>
  );
}

export function CopyButton({ text, label = "Copy", className }: { text: string; label?: string; className?: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      onClick={async () => {
        await navigator.clipboard.writeText(text);
        setCopied(true);
        setTimeout(() => setCopied(false), 1400);
      }}
      className={cn("text-muted-foreground hover:text-foreground inline-flex items-center gap-1 text-xs transition-colors", className)}
    >
      <AnimatePresence mode="wait" initial={false}>
        <motion.span key={copied ? "y" : "n"} initial={{ scale: 0.7, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.7, opacity: 0 }} transition={{ duration: 0.12 }}>
          {copied ? <Check className="text-primary size-3.5" /> : <Copy className="size-3.5" />}
        </motion.span>
      </AnimatePresence>
      {copied ? "Copied" : label}
    </button>
  );
}

export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  body,
  confirmLabel = "Delete",
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  body: string;
  confirmLabel?: string;
  onConfirm: () => void | Promise<void>;
}) {
  const [pending, start] = useTransition();
  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{body}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction
            variant="destructive"
            disabled={pending}
            onClick={() =>
              start(async () => {
                await onConfirm();
                onOpenChange(false);
              })
            }
          >
            {pending ? "Working…" : confirmLabel}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

export function LockedModule({ feature, planName, description }: { feature: string; planName: string; description: string }) {
  return (
    <div className="panel relative overflow-hidden px-6 py-16 text-center">
      <span className="relative mx-auto inline-block">
        <Sprout size={64} mood="think" className="float-slow" />
        <span className="bg-card text-muted-foreground absolute -right-3 -bottom-1 flex size-7 items-center justify-center rounded-lg border">
          <Lock className="size-3.5" />
        </span>
      </span>
      <h2 className="font-display mt-4 text-xl font-semibold tracking-tight">{feature} is on the {planName} plan</h2>
      <p className="text-muted-foreground mx-auto mt-1.5 max-w-md text-sm leading-relaxed">{description}</p>
      <Link href="/app/settings?tab=subscription" className={cn(buttonVariants(), "mt-5")}>
        View plans
      </Link>
    </div>
  );
}

export function ContextChips({ sources }: { sources: { label: string }[] }) {
  if (!sources?.length) return null;
  return (
    <div className="mb-4 flex flex-wrap items-center gap-1.5">
      <span className="text-muted-foreground text-xs">Used:</span>
      {sources.map((s) => (
        <span key={s.label} className="bg-muted rounded-md px-1.5 py-0.5 text-[0.6875rem]">
          {s.label}
        </span>
      ))}
    </div>
  );
}

export function Field({ label, htmlFor, hint, children }: { label: string; htmlFor?: string; hint?: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5">
      <label htmlFor={htmlFor} className="text-[0.8125rem] font-medium">
        {label}
      </label>
      {children}
      {hint && <p className="text-muted-foreground text-xs leading-snug">{hint}</p>}
    </div>
  );
}

/** Runs a server action and reports failure as a toast. Returns the action's data on success. */
export async function toastAction<T>(
  promise: Promise<{ ok: true; data: T } | { ok: false; error: string }>,
  success?: string,
): Promise<{ ok: boolean; data?: T }> {
  const result = await promise;
  if (!result.ok) {
    toast.error(result.error);
    return { ok: false };
  }
  if (success) toast.success(success);
  return { ok: true, data: result.data };
}

export { Button };
