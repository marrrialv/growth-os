import { Check, Minus } from "lucide-react";
import type { Metadata } from "next";
import { Sprout } from "@/components/sprout";
import { Faq } from "@/components/marketing/faq";
import { FinalCta } from "@/components/marketing/sections/final-cta";
import { PricingCards } from "@/components/marketing/pricing-cards";
import { SiteFooter, SiteNav } from "@/components/marketing/site-chrome";
import { FEATURE_LABELS, PLAN_ORDER, PLANS, type Feature } from "@/lib/billing/plans";

export const metadata: Metadata = { title: "Pricing" };

const FEATURE_ROWS: Feature[] = ["launch_path", "content_plan", "audits", "strategist", "plan_7", "plan_30", "plan_90", "marketing", "conversion", "pricing", "retention", "competitors", "analytics_ai", "experiments", "integrations", "automations", "exports"];

export default function PricingPage() {
  return (
    <>
      <SiteNav />
      <main>
        <section className="mx-auto max-w-6xl px-5 pt-14 pb-14 md:px-8 md:pt-20">
          <Sprout size={64} mood="happy" className="float-slow mb-6" />
          <h1 className="display max-w-3xl text-[3rem] md:text-[5rem]">Simple plans. <span className="text-primary text-glow">Clear limits.</span></h1>
          <p className="text-muted-foreground mt-5 max-w-xl text-lg leading-relaxed">
            AI work uses credits from a monthly allowance, and you can always see how many you&apos;ve used. No plan is unlimited, so nothing surprises you.
          </p>
        </section>
        <section className="mx-auto max-w-6xl px-5 md:px-8">
          <PricingCards />
        </section>
        <section className="mx-auto max-w-6xl px-5 py-20 md:px-8">
          <h2 className="text-lg font-medium tracking-tight">Compare plans</h2>
          <div className="mt-5 overflow-x-auto rounded-xl border">
            <table className="bg-card w-full min-w-[40rem] text-sm">
              <thead>
                <tr className="border-b text-left">
                  <th className="p-3.5 font-medium" scope="col"><span className="sr-only">Feature</span></th>
                  {PLAN_ORDER.map((id) => (<th key={id} className="p-3.5 font-medium" scope="col">{PLANS[id].name}</th>))}
                </tr>
              </thead>
              <tbody className="divide-y">
                {([
                  ["AI credits a month", (p) => p.creditsPerMonth.toLocaleString()],
                  ["Website audits a month", (p) => p.auditsPerMonth],
                  ["Business workspaces", (p) => p.maxWorkspaces],
                  ["Competitors tracked", (p) => p.maxCompetitors || "None"],
                  ["People per workspace", (p) => p.maxMembers],
                ] as [string, (p: (typeof PLANS)["free"]) => React.ReactNode][]).map(([label, value]) => (
                  <tr key={label}>
                    <th scope="row" className="text-muted-foreground p-3.5 text-left font-normal">{label}</th>
                    {PLAN_ORDER.map((id) => (<td key={id} className="p-3.5">{value(PLANS[id])}</td>))}
                  </tr>
                ))}
                {FEATURE_ROWS.map((feature) => (
                  <tr key={feature}>
                    <th scope="row" className="text-muted-foreground p-3.5 text-left font-normal">{FEATURE_LABELS[feature]}</th>
                    {PLAN_ORDER.map((id) => (
                      <td key={id} className="p-3.5">
                        {PLANS[id].features.includes(feature) ? (
                          <Check className="text-primary size-4" aria-label="Included" />
                        ) : (
                          <Minus className="text-muted-foreground/50 size-4" aria-label="Not included" />
                        )}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
        <section className="mx-auto grid max-w-6xl gap-10 px-5 pb-24 md:grid-cols-[1fr_2fr] md:px-8">
          <h2 className="display text-[2.25rem]">Questions</h2>
          <Faq />
        </section>
      </main>
      <FinalCta />
      <SiteFooter />
    </>
  );
}
