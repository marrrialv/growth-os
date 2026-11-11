import { Faq } from "@/components/marketing/faq";
import { Eyebrow, Marquee, Reveal, Scramble } from "@/components/marketing/fx";
import { Hero } from "@/components/marketing/hero";
import { PricingCards } from "@/components/marketing/pricing-cards";
import { Bento } from "@/components/marketing/sections/bento";
import { BlueprintDemo } from "@/components/marketing/sections/blueprint-demo";
import { ChatDemo } from "@/components/marketing/sections/chat-demo";
import { ContextTerminal } from "@/components/marketing/sections/context-terminal";
import { DragDemo } from "@/components/marketing/sections/drag-demo";
import { FinalCta } from "@/components/marketing/sections/final-cta";
import { GrowToy } from "@/components/marketing/sections/grow-toy";
import { Honesty } from "@/components/marketing/sections/honesty";
import { LogoCloud } from "@/components/marketing/sections/logo-cloud";
import { LostSection } from "@/components/marketing/sections/lost-section";
import { Orbit } from "@/components/marketing/sections/orbit";
import { ProductWindow } from "@/components/marketing/sections/product-window";
import { Receipt } from "@/components/marketing/sections/receipt";
import { Scanner } from "@/components/marketing/sections/scanner";
import { StudioDemo } from "@/components/marketing/sections/studio-demo";
import { SiteFooter, SiteNav } from "@/components/marketing/site-chrome";
import { ASSET_TYPES } from "@/lib/ai/catalog";
import { BUSINESS_MODELS } from "@/lib/domain";
import Link from "next/link";

const pill = "bg-card text-muted-foreground rounded-full border px-4 py-2 text-sm whitespace-nowrap";
const FORMATS = ["Google Ads", "Meta Ads", "Newsletters", "Video scripts", "Campaign briefs", "Content calendars", "Launch announcements", "Short-form hooks", "Email sequences"];

function Heading({ eyebrow, title, body, center }: { eyebrow: string; title: string; body?: string; center?: boolean }) {
  return (
    <Reveal className={center ? "mx-auto max-w-3xl text-center" : "max-w-3xl"}>
      <Eyebrow>{eyebrow}</Eyebrow>
      <h2 className="display mt-4 text-[2.5rem] md:text-[4rem]">{title}</h2>
      {body && <p className="text-muted-foreground mt-5 text-[1.0625rem] leading-relaxed">{body}</p>}
    </Reveal>
  );
}

export default function HomePage() {
  return (
    <>
      <SiteNav />
      <div className="grid-lines relative -mt-[4.25rem] pt-[4.25rem]">
        <Hero />
      </div>

      <main>
        <section className="relative z-10 -mt-10 md:-mt-16">
          <ProductWindow />
        </section>

        <section className="pt-[4.5rem] pb-6 md:pt-20 md:pb-8">
          <p className="section-label mb-6 text-center"><Scramble text="Built for every kind of online business" /></p>
          <div className="space-y-3">
            <Marquee speed={46} items={[...BUSINESS_MODELS].filter((m) => m.id !== "other").sort((a, b) => Number(b.id === "startup") - Number(a.id === "startup")).map((m) => (<span key={m.id} className={pill}>{m.label}</span>))} />
            <Marquee reverse speed={52} items={FORMATS.map((f) => (<span key={f} className={pill}>{f}</span>))} />
          </div>
        </section>

        <LostSection />

        <Scanner />

        <section className="mx-auto max-w-6xl px-5 py-28 md:px-8 md:py-44">
          <Heading eyebrow="One system" title="Not ten tools. One loop." body="Every module shares one understanding of your business, so what you learn in one place shows up everywhere else." />
          <Reveal className="mt-14"><Orbit /></Reveal>
        </section>

        <section className="theme-ivory rounded-[2rem] md:rounded-[3.5rem]">
          <div className="mx-auto grid max-w-6xl items-center gap-12 px-5 py-24 md:px-8 md:py-36 lg:grid-cols-2">
            <div>
              <Heading eyebrow="Growth Strategist" title="Ask it anything. It already knows your business." body="Answers take a position, explain the trade-offs and state their assumptions. Any recommendation becomes a task in one click." />
            </div>
            <Reveal delay={0.1}><ChatDemo /></Reveal>
          </div>
        </section>

        <section className="relative overflow-hidden pt-28 pb-10 md:pt-44 md:pb-16">
          <div aria-hidden className="pointer-events-none absolute inset-0">
            <div className="blob-drift absolute top-[22%] -left-[12%] size-[38rem] rounded-full bg-[radial-gradient(circle,rgb(184,242,78,0.3),transparent_66%)]" />
            <div className="blob-drift blob-drift-alt absolute -right-[12%] bottom-[2%] size-[40rem] rounded-full bg-[radial-gradient(circle,rgb(255,138,61,0.26),transparent_66%)]" />
            <div className="grain absolute inset-0" />
          </div>
          <div className="relative px-5 md:px-8">
            <Heading center eyebrow="Everywhere your customers are" title="Write for every platform, from one brain." body="Growth OS knows each format and its limits, and starts from what it already knows about your business. Hover a logo to see what it writes." />
            <Reveal className="mt-6 md:mt-10"><LogoCloud /></Reveal>
            <p className="text-muted-foreground mx-auto mt-6 max-w-2xl text-center font-mono text-[0.6875rem] leading-relaxed">
              Growth OS writes drafts for these platforms, and you publish them. It doesn&apos;t connect to or post on them yet. Logos belong to their owners, and Growth OS isn&apos;t affiliated with or endorsed by them.
            </p>
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-5 pt-28 md:px-8 md:pt-44">
          <Heading eyebrow="Content Planner" title="Never wonder what to post again." body="Not just &quot;post more&quot;. You get the exact idea, the point of view, what to photograph or film, the words for every slide, and a to-do list. Tap through this example." />
          <Reveal className="mt-12"><BlueprintDemo /></Reveal>
        </section>

        <section className="mx-auto max-w-6xl px-5 py-28 md:px-8 md:py-44">
          <Heading eyebrow="Marketing Studio" title="Pick a format. Pick a tone. Go." body={`${ASSET_TYPES.length} formats, from Google Ads to launch plans. Edit, refine, export and organize everything into campaigns. Try the buttons.`} />
          <Reveal className="mt-12"><StudioDemo /></Reveal>
        </section>

        <section className="mx-auto max-w-6xl px-5 pb-28 md:px-8 md:pb-44">
          <Heading eyebrow="Growth Planner" title="Good advice is useless on a shelf." body="Drag a recommendation onto the board. In the app it becomes a task with a date, a priority and an expected outcome." />
          <Reveal className="mt-12"><DragDemo /></Reveal>
        </section>

        <section className="bg-card border-y">
          <div className="mx-auto max-w-6xl px-5 py-24 md:px-8 md:py-36">
            <Heading eyebrow="Please touch" title="Tick the tasks. Watch it grow." />
            <Reveal className="mt-12"><GrowToy /></Reveal>
            <p className="text-muted-foreground mt-6 font-mono text-xs">This is a toy. Real growth takes longer, and we can&apos;t promise a flower.</p>
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-5 py-28 md:px-8 md:py-44">
          <Heading eyebrow="Under the hood" title="The right context. Nothing extra." body="Each job loads only what it needs, keeps website text marked as untrusted, and has to label its evidence. Switch workflows to see what each one reads." />
          <Reveal className="mt-12"><ContextTerminal /></Reveal>
        </section>

        <section className="mx-auto max-w-6xl px-5 pb-28 md:px-8 md:pb-44">
          <Heading eyebrow="And the rest" title="Plenty more where that came from." />
          <Reveal className="mt-12"><Bento /></Reveal>
        </section>

        <section className="theme-ivory rounded-[2rem] md:rounded-[3.5rem]">
          <div className="mx-auto max-w-6xl px-5 py-24 md:px-8 md:py-36">
            <Reveal><Eyebrow>What it will never do</Eyebrow></Reveal>
            <div className="mt-8"><Honesty /></div>
            <Reveal className="mt-10 max-w-xl">
              <p className="text-muted-foreground text-[1.0625rem] leading-relaxed">AI is good at sounding sure. So Growth OS separates what it verified from what it&apos;s assuming, and marks anything it can&apos;t find as unavailable.</p>
            </Reveal>
          </div>
        </section>

        <section className="mx-auto grid max-w-6xl items-start gap-12 px-5 py-28 md:px-8 md:py-44 lg:grid-cols-2">
          <Heading eyebrow="Credits" title="Know what you're paying for." body="AI work uses credits from your monthly allowance. No plan is unlimited, and failed runs are free. Scroll to print the receipt." />
          <Receipt />
        </section>

        <section className="mx-auto max-w-6xl px-5 pb-28 md:px-8 md:pb-40">
          <div className="mb-10 flex flex-wrap items-end justify-between gap-4">
            <Heading eyebrow="Pricing" title="Start free. Upgrade when it's working." />
            <Link href="/pricing" className="text-primary text-sm font-medium underline-offset-4 hover:underline">Compare plans</Link>
          </div>
          <Reveal><PricingCards /></Reveal>
        </section>

        <section id="faq" className="mx-auto grid max-w-6xl scroll-mt-24 gap-10 px-5 pb-28 md:grid-cols-[1fr_2fr] md:px-8 md:pb-40">
          <h2 className="display text-[2.5rem] md:text-[3.25rem]">Questions</h2>
          <Faq />
        </section>

        <FinalCta />
        <SiteFooter />
      </main>
    </>
  );
}
