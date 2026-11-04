import { cn } from "@/lib/utils";

/** The Growth OS mark: three rising strata. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden className={cn("size-6", className)}>
      <rect width="24" height="24" rx="6.5" fill="currentColor" />
      <path d="M5.5 17.5h13" stroke="var(--logo-ink, #f5f3ee)" strokeWidth="1.8" strokeLinecap="round" />
      <path d="M7.5 13.25h9" stroke="var(--logo-ink, #f5f3ee)" strokeWidth="1.8" strokeLinecap="round" opacity=".72" />
      <path d="M10 9h4" stroke="var(--logo-ink, #f5f3ee)" strokeWidth="1.8" strokeLinecap="round" opacity=".45" />
    </svg>
  );
}

export function Logo({ className, onDark }: { className?: string; onDark?: boolean }) {
  return (
    <span className={cn("inline-flex items-center gap-2 text-[0.9375rem] font-medium tracking-[-0.01em]", className)}>
      <LogoMark className={onDark ? "text-on-charcoal [--logo-ink:#252824]" : "text-charcoal"} />
      Growth OS
    </span>
  );
}
