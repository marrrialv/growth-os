"use client";

import { Sprout } from "@/components/sprout";
import { GrowthField, Magnetic, Marquee, ScrollProgress } from "./fx";
import { ArrowLink } from "./site-chrome";

const FORMATS = ["Website audits", "Google Ads", "Meta Ads", "Email sequences", "Video hooks", "Landing pages", "Pricing tiers", "Competitor reports", "Growth plans", "A/B tests"];

export function Hero() {
  return (
    <section className="relative overflow-hidden px-5 pt-14 pb-44 text-center md:pt-20 md:pb-56">
      <ScrollProgress />
      <div className="absolute inset-x-0 bottom-0 h-[62%]">
        <GrowthField />
      </div>
      <div className="animate-in fade-in slide-in-from-bottom-3 pointer-events-none relative z-10 mx-auto max-w-6xl duration-700 ease-out">
        <h1 className="display text-on-charcoal text-[2.75rem] sm:text-[3.75rem] md:text-[4.25rem] xl:text-[4.75rem]">
          Your business has room to <span className="text-primary text-glow">grow.</span>
          <span className="block">Find out exactly where.</span>
        </h1>
        <p className="text-on-charcoal-muted mx-auto mt-7 max-w-xl text-[1.0625rem] leading-relaxed md:text-lg">
          Growth OS reads your website, learns your business, and connects what it finds to the marketing, conversion and planning work that fixes it.
        </p>
        <div className="pointer-events-auto mt-8 flex flex-col items-center gap-3">
          <Sprout size={64} mood="happy" className="float-slow" />
          <Magnetic>
            <ArrowLink href="/signup" tone="forest" className="btn-glow">Start free</ArrowLink>
          </Magnetic>
          <p className="text-on-charcoal-muted font-mono text-xs">Free plan available. No credit card needed.</p>
        </div>
      </div>
      <div className="absolute inset-x-0 bottom-28 z-10 md:bottom-36">
        <Marquee
          items={FORMATS.map((item) => (
            <span key={item} className="bg-card/80 text-muted-foreground rounded-lg border px-3 py-1.5 font-mono text-xs whitespace-nowrap backdrop-blur">
              {item}
            </span>
          ))}
        />
      </div>
    </section>
  );
}
