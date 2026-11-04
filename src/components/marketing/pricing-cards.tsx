import { Check } from "lucide-react";
import Link from "next/link";
import { PLAN_ORDER, PLANS } from "@/lib/billing/plans";
import { cn } from "@/lib/utils";

export function PricingCards() {
  return (
    <div className="grid gap-px overflow-hidden rounded-2xl border bg-border sm:grid-cols-2 lg:grid-cols-4">
      {PLAN_ORDER.map((id) => {
        const plan = PLANS[id];
        const featured = id === "pro";
        return (
          <div key={id} className={cn("flex flex-col p-6", featured ? "bg-charcoal text-on-charcoal" : "bg-card")}>
            <div className="flex items-center justify-between">
              <h3 className="text-[0.9375rem] font-medium">{plan.name}</h3>
              {featured && <span className="bg-primary text-primary-foreground rounded-md px-1.5 py-0.5 text-[0.6875rem]">Full system</span>}
            </div>
            <p className={cn("mt-0.5 text-[0.8125rem]", featured ? "text-on-charcoal-muted" : "text-muted-foreground")}>{plan.tagline}</p>
            <p className="display mt-6 text-[2.75rem]">
              ${plan.monthlyPrice}
              <span className={cn("ml-1 font-sans text-[0.8125rem] tracking-normal", featured ? "text-on-charcoal-muted" : "text-muted-foreground")}>/ month</span>
            </p>
            <ul className="mt-6 flex-1 space-y-2.5 text-[0.8125rem]">
              {plan.highlights.map((item) => (
                <li key={item} className="flex gap-2">
                  <Check className={cn("mt-0.5 size-3.5 shrink-0", featured ? "text-on-charcoal-muted" : "text-primary")} />
                  {item}
                </li>
              ))}
            </ul>
            <Link
              href="/signup"
              className={cn(
                "mt-7 inline-flex h-10 items-center justify-center rounded-lg text-sm font-medium transition-colors active:scale-[0.985]",
                featured ? "bg-on-charcoal text-charcoal hover:bg-white" : "bg-secondary hover:bg-input",
              )}
            >
              {id === "free" ? "Start free" : `Choose ${plan.name}`}
            </Link>
          </div>
        );
      })}
    </div>
  );
}
