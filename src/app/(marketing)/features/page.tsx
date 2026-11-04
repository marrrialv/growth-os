import type { Metadata } from "next";
import { Reveal } from "@/components/marketing/reveal";
import { ArrowLink, SiteFooter, SiteNav } from "@/components/marketing/site-chrome";

export const metadata: Metadata = { title: "Features" };

const SECTIONS = [
  {
    label: "Understand",
    title: "Know what's really on your site, and what isn't.",
    items: [
      ["Business Intelligence", ["Reads your public homepage and pricing page", "Reports positioning, CTAs, navigation, trust signals and SEO basics", "Keeps verified observations apart from assumptions", "Saves every audit so you can come back to it"]],
      ["Competitor Intelligence", ["Profiles competitors from their public pages", "Marks each finding observed, inferred or unavailable", "Generates side-by-side comparison reports", "Suggests possible ways to differentiate"]],
      ["Analytics", ["Manual KPI entry, with metrics suited to your business model", "Trends and previous-period comparisons", "Goal progress connected to real metrics", "AI summaries that only state what the numbers show"]],
    ],
  },
  {
    label: "Create and improve",
    title: "Work that starts from what you've learned.",
    items: [
      ["Marketing Studio", ["17 formats, from Google Ads to video scripts", "Controls for objective, audience, platform, tone and format", "Edit, regenerate, refine, copy and export", "Organize everything into campaigns"]],
      ["Conversion Studio", ["Analyze a live page or pasted copy", "Better headlines, CTAs and value propositions", "Wireframe-style page structures", "A/B test ideas with falsifiable hypotheses"]],
      ["Pricing & Monetization", ["Review your structure and find weak spots", "Develop tiers and compare packaging", "Upsell ideas and pricing-page copy", "Data-backed conclusions kept apart from general advice"]],
      ["Onboarding & Retention", ["Find friction in your onboarding flow", "Welcome emails and complete sequences", "Retention campaigns with triggers", "Churn risks, when you provide data"]],
    ],
  },
  {
    label: "Decide and execute",
    title: "Turn advice into finished work.",
    items: [
      ["Growth Strategist", ["Ask questions in the context of your business", "Draws on your audits, goals, metrics and plans", "Recommendations include steps, assumptions and measures", "Convert any recommendation into a task"]],
      ["Growth Planner", ["7, 30 and 90-day plans fitted to your resources", "Each plan creates a project full of tasks", "Tasks carry priorities, dates and expected outcomes", "Links back to the module that helps do the work"]],
      ["Projects & Tasks", ["Board and date views", "Projects, priorities and notes", "Animated status changes that keep you oriented", "One place for everything you've decided to do"]],
    ],
  },
] as const;

export default function FeaturesPage() {
  return (
    <>
      <SiteNav />
      <main>
        <section className="mx-auto max-w-6xl px-5 pt-14 pb-16 md:px-8 md:pt-20">
          <h1 className="display max-w-4xl text-[3rem] md:text-[4.5rem]">Everything you need to find out what to do, and then do it.</h1>
          <p className="text-muted-foreground mt-5 max-w-xl text-lg leading-relaxed">
            Ten modules that share one understanding of your business, so nothing you learn gets lost between tools.
          </p>
        </section>
        {SECTIONS.map((section) => (
          <section key={section.label} className="border-t">
            <div className="mx-auto grid max-w-6xl gap-10 px-5 py-16 md:grid-cols-[1fr_2fr] md:px-8 md:py-24">
              <Reveal>
                <p className="section-label">{section.label}</p>
                <h2 className="display mt-3 text-[2rem] md:text-[2.5rem]">{section.title}</h2>
              </Reveal>
              <div className="divide-y">
                {section.items.map(([name, points]) => (
                  <Reveal key={name} className="grid gap-3 py-6 first:pt-0 sm:grid-cols-[11rem_1fr]">
                    <h3 className="text-[0.9375rem] font-medium">{name}</h3>
                    <ul className="text-muted-foreground space-y-1.5 text-sm">
                      {points.map((p) => (<li key={p}>{p}</li>))}
                    </ul>
                  </Reveal>
                ))}
              </div>
            </div>
          </section>
        ))}
        <section className="px-3 pb-3 md:px-5 md:pb-5">
          <div className="bg-charcoal grid-lines rounded-[1.75rem] px-6 py-20 text-center">
            <h2 className="display text-on-charcoal text-[2.5rem] md:text-[3.25rem]">Start with one audit.</h2>
            <ArrowLink href="/signup" className="mt-8">Start free</ArrowLink>
          </div>
        </section>
      </main>
      <SiteFooter />
    </>
  );
}
