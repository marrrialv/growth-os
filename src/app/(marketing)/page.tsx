import { BarChart3, Compass, Globe, ListChecks, MessagesSquare, PanelsTopLeft, PenLine, Repeat, Swords, Tag } from "lucide-react";
import Link from "next/link";
import { Faq } from "@/components/marketing/faq";
import { Hero } from "@/components/marketing/hero";
import { LoopShowcase } from "@/components/marketing/loop-showcase";
import { PricingCards } from "@/components/marketing/pricing-cards";
import { Reveal } from "@/components/marketing/reveal";
import { ArrowLink, SiteFooter, SiteNav } from "@/components/marketing/site-chrome";

const MODULES = [
  { icon: Globe, name: "Business Intelligence", line: "Audit your site's positioning, messaging, trust signals and SEO basics." },
  { icon: MessagesSquare, name: "Growth Strategist", line: "Ask hard questions. Get prioritized answers with trade-offs." },
  { icon: PenLine, name: "Marketing Studio", line: "Ads, emails, posts, scripts and campaign briefs in your voice." },
  { icon: PanelsTopLeft, name: "Conversion Studio", line: "Rewrite pages, sharpen CTAs and design A/B tests." },
  { icon: Tag, name: "Pricing & Monetization", line: "Review tiers, packaging, upsells and pricing-page copy." },
  { icon: Repeat, name: "Onboarding & Retention", line: "Find friction and write the emails that keep customers." },
  { icon: Swords, name: "Competitor Intelligence", line: "Compare public positioning and pricing. Unknowns stay marked unknown." },
  { icon: BarChart3, name: "Analytics", line: "Track your KPIs, compare periods and watch goal progress." },
  { icon: Compass, name: "Growth Planner", line: "Generate 7, 30 and 90-day plans you can actually finish." },
  { icon: ListChecks, name: "Projects & Tasks", line: "Every recommendation can become a task with one click." },
];

const EVIDENCE = [
  { label: "Verified", tone: "bg-forest-soft text-forest-ink", text: "Directly observed on your website or in numbers you entered." },
  { label: "Reported", tone: "bg-slate-soft text-slate-ink", text: "Something you told Growth OS. Taken as given, not checked." },
  { label: "Assumption", tone: "bg-amber-soft text-amber-ink", text: "A reasonable inference. Stated plainly so you can correct it." },
  { label: "Hypothesis", tone: "bg-clay-soft text-clay-ink", text: "An idea worth testing. Comes with how to measure it." },
];

export default function HomePage() {
  return (
    <>
      <div className="bg-charcoal grid-lines relative">
        <SiteNav onDark />
        <Hero />
      </div>

      {/* The ivory sheet rises over the hero. */}
      <main className="bg-background relative z-10 -mt-20 rounded-t-[2rem] md:-mt-28 md:rounded-t-[2.75rem]">
        <section className="mx-auto max-w-6xl px-5 pt-20 pb-24 md:px-8 md:pt-28 md:pb-32">
          <Reveal className="max-w-2xl">
            <p className="section-label">How it connects</p>
            <h2 className="display mt-3 text-[2.5rem] md:text-[3.5rem]">From finding the problem to fixing it, without changing tabs.</h2>
          </Reveal>
          <Reveal delay={0.1} className="mt-12 md:mt-16">
            <LoopShowcase />
          </Reveal>
        </section>

        <section className="border-t">
          <div className="mx-auto grid max-w-6xl gap-10 px-5 py-20 md:grid-cols-[1fr_2fr] md:px-8 md:py-28">
            <Reveal>
              <h2 className="display text-[2.25rem] md:text-[2.75rem]">One system, not ten tools.</h2>
              <p className="text-muted-foreground mt-4 leading-relaxed">
                Every module shares the same understanding of your business. An audit informs the strategist. A
                recommendation becomes a task. A goal connects to a metric.
              </p>
            </Reveal>
            <Reveal delay={0.08}>
              <div className="grid overflow-hidden rounded-2xl border bg-border gap-px sm:grid-cols-2">
                {MODULES.map((m) => (
                  <div key={m.name} className="bg-card hover:bg-background group p-5 transition-colors duration-200">
                    <m.icon className="text-primary size-[1.125rem] transition-transform duration-300 ease-[var(--ease-out-soft)] group-hover:-translate-y-0.5" />
                    <p className="mt-3 text-sm font-medium">{m.name}</p>
                    <p className="text-muted-foreground mt-1 text-[0.8125rem] leading-relaxed">{m.line}</p>
                  </div>
                ))}
              </div>
              <Link href="/features" className="text-primary mt-5 inline-block text-sm font-medium underline-offset-4 hover:underline">
                See what each module does
              </Link>
            </Reveal>
          </div>
        </section>

        <section className="bg-secondary/50 border-y">
          <div className="mx-auto grid max-w-6xl items-center gap-12 px-5 py-20 md:grid-cols-2 md:px-8 md:py-28">
            <Reveal>
              <p className="section-label">Evidence, not confidence</p>
              <h2 className="display mt-3 text-[2.25rem] md:text-[3rem]">It tells you how it knows.</h2>
              <p className="text-muted-foreground mt-5 max-w-md leading-relaxed">
                AI is good at sounding sure. So findings in Growth OS carry a label that shows where they come from.
                Competitor data that isn&apos;t public is marked unavailable. Nothing is invented to fill a gap.
              </p>
            </Reveal>
            <Reveal delay={0.08}>
              <ul className="panel divide-y">
                {EVIDENCE.map((e) => (
                  <li key={e.label} className="flex items-start gap-4 p-4">
                    <span className={`${e.tone} w-[5.25rem] shrink-0 rounded-md py-0.5 text-center text-xs font-medium`}>{e.label}</span>
                    <span className="text-sm leading-snug">{e.text}</span>
                  </li>
                ))}
              </ul>
            </Reveal>
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-5 py-20 md:px-8 md:py-28">
          <Reveal className="mb-10 flex flex-wrap items-end justify-between gap-4">
            <h2 className="display text-[2.25rem] md:text-[3rem]">Start free. Upgrade when it&apos;s working.</h2>
            <Link href="/pricing" className="text-primary text-sm font-medium underline-offset-4 hover:underline">Compare plans</Link>
          </Reveal>
          <Reveal delay={0.06}>
            <PricingCards />
          </Reveal>
        </section>

        <section id="faq" className="mx-auto grid max-w-6xl scroll-mt-10 gap-10 px-5 pb-24 md:grid-cols-[1fr_2fr] md:px-8 md:pb-32">
          <h2 className="display text-[2.25rem] md:text-[2.75rem]">Questions</h2>
          <Faq />
        </section>

        <section className="px-3 pb-3 md:px-5 md:pb-5">
          <div className="bg-charcoal grid-lines rounded-[1.75rem] px-6 py-20 text-center md:py-28">
            <h2 className="display text-on-charcoal mx-auto max-w-2xl text-[2.5rem] md:text-[3.75rem]">See what&apos;s holding your business back.</h2>
            <p className="text-on-charcoal-muted mx-auto mt-5 max-w-md">Set up your workspace in a few minutes, then audit your site.</p>
            <ArrowLink href="/signup" className="mt-8">Start free</ArrowLink>
          </div>
        </section>
        <SiteFooter />
      </main>
    </>
  );
}
