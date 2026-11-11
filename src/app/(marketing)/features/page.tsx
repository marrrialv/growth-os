import type { Metadata } from "next";
import { ASSET_TYPES } from "@/lib/ai/catalog";
import { Eyebrow, Reveal, SpotlightCard, TwinkleField } from "@/components/marketing/fx";
import { GrowthField } from "@/components/marketing/fx";
import { Sprout } from "@/components/sprout";
import { ArrowLink, SiteFooter, SiteNav } from "@/components/marketing/site-chrome";

export const metadata: Metadata = { title: "Features" };

const SECTIONS = [
  {
    label: "Just starting out",
    title: "No idea where to start? Start here.",
    items: [
      ["Launch Path", ["A plain-English roadmap for new businesses and apps", "Exact steps for each stage, with a clear finish line", "Every marketing word explained", "A list of what you can safely ignore for now"]],
      ["Content Planner", ["What to post this week, on the platforms you choose", "The point of view, and how to film or shoot it", "Image direction, framing and style", "Slide-by-slide or shot-by-shot structure, and captions ready to paste", "A to-do list for each post, which becomes real tasks"]],
    ],
  },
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
      ["Marketing Studio", [`${ASSET_TYPES.length} formats, from Google Ads to launch plans`, "Controls for objective, audience, platform, tone and format", "Edit, regenerate, refine, copy and export", "Organize everything into campaigns"]],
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
        <section className="relative overflow-hidden">
          <div className="absolute inset-0 opacity-70"><TwinkleField /></div>
          <div className="relative mx-auto max-w-6xl px-5 pt-20 pb-24 md:px-8 md:pt-28">
            <Sprout size={72} mood="happy" className="float-slow mb-6" />
            <h1 className="display max-w-4xl text-[3rem] md:text-[5rem]">Everything you need to find out what to do, and then do it.</h1>
            <p className="text-muted-foreground mt-6 max-w-xl text-lg leading-relaxed">
              Twelve modules that share one understanding of your business, so nothing you learn gets lost between tools.
            </p>
          </div>
        </section>
        {SECTIONS.map((section) => (
          <section key={section.label} className="border-t">
            <div className="mx-auto grid max-w-6xl gap-10 px-5 py-16 md:grid-cols-[1fr_2fr] md:px-8 md:py-24">
              <Reveal>
                <Eyebrow>{section.label}</Eyebrow>
                <h2 className="display mt-3 text-[2rem] md:text-[2.5rem]">{section.title}</h2>
              </Reveal>
              <div className="space-y-3">
                {section.items.map(([name, points]) => (
                  <Reveal key={name}>
                    <SpotlightCard className="grid gap-3 p-5 sm:grid-cols-[11rem_1fr]">
                      <h3 className="font-display text-lg font-semibold tracking-tight">{name}</h3>
                      <ul className="text-muted-foreground space-y-1.5 text-sm">
                        {points.map((p) => (<li key={p}>{p}</li>))}
                      </ul>
                    </SpotlightCard>
                  </Reveal>
                ))}
              </div>
            </div>
          </section>
        ))}
        <section className="px-3 pb-3 md:px-5 md:pb-5">
          <div className="bg-card relative overflow-hidden rounded-[1.75rem] border px-6 py-24 text-center">
            <div className="absolute inset-x-0 bottom-0 h-2/3 opacity-70"><GrowthField /></div>
            <div className="pointer-events-none relative">
              <h2 className="display text-[2.5rem] md:text-[4rem]">Start with one audit.</h2>
              <div className="pointer-events-auto"><ArrowLink href="/signup" tone="forest" className="btn-glow mt-8">Start free</ArrowLink></div>
            </div>
          </div>
        </section>
      </main>
      <SiteFooter />
    </>
  );
}
