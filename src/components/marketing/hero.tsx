"use client";

import { AnimatePresence, motion } from "motion/react";
import { useEffect, useState } from "react";
import { ArrowLink } from "./site-chrome";
import { cn } from "@/lib/utils";

const MODELS = [
  { id: "SaaS", asks: "activation, churn and how you charge", tracks: "MRR, churn, CAC, LTV" },
  { id: "E-commerce", asks: "average order value, conversion and channels", tracks: "Revenue, AOV, conversion rate" },
  { id: "Digital products", asks: "your offers, funnel and list size", tracks: "Sales, subscribers, email performance" },
  { id: "Agencies", asks: "deal size, pipeline and client capacity", tracks: "Revenue, leads, close rate" },
  { id: "Creators", asks: "audience, platforms and monetization", tracks: "Subscribers, revenue, click rate" },
  { id: "Consultants", asks: "your core offer, lead sources and capacity", tracks: "Revenue, leads, conversion" },
];

export function Hero() {
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (paused) return;
    const timer = setInterval(() => setIndex((i) => (i + 1) % MODELS.length), 3800);
    return () => clearInterval(timer);
  }, [paused]);

  const model = MODELS[index];

  return (
    <section className="relative px-5 pt-16 pb-36 text-center md:pt-24 md:pb-44">
      <div className="animate-in fade-in slide-in-from-bottom-3 relative z-10 mx-auto max-w-6xl duration-700 ease-out">
        <h1 className="display text-on-charcoal text-[2.75rem] sm:text-[3.75rem] md:text-[4.75rem]">
          <span className="block">
            Your business has room to{" "}
            <span className="whitespace-nowrap">
              <span className="bg-charcoal-soft border-charcoal-line relative mx-0.5 inline-flex translate-y-[0.06em] items-center gap-[0.2em] rounded-[0.3em] border py-[0.02em] pr-[0.28em] pl-[0.14em] align-baseline">
                <RisingBars />
                <em className="font-normal">grow</em>
              </span>
              .
            </span>
          </span>
          <span className="block">Find out exactly where.</span>
        </h1>
        <p className="text-on-charcoal-muted mx-auto mt-7 max-w-xl text-[1.0625rem] leading-relaxed md:text-lg">
          Growth OS reads your website, learns your business, and connects what it finds to the marketing, conversion
          and planning work that fixes it. All in one workspace.
        </p>
        <div className="mt-9 flex flex-col items-center gap-3">
          <ArrowLink href="/signup">Start free</ArrowLink>
          <p className="text-on-charcoal-muted text-xs">Free plan available. No credit card needed.</p>
        </div>
      </div>

      <div
        className="animate-in fade-in relative z-10 mx-auto mt-16 max-w-3xl delay-300 duration-700 ease-out fill-mode-both"
        onMouseEnter={() => setPaused(true)}
        onMouseLeave={() => setPaused(false)}
      >
        <div className="bg-charcoal-soft/70 border-charcoal-line mx-auto flex w-fit max-w-full gap-0.5 overflow-x-auto rounded-xl border p-1 [scrollbar-width:none]">
          {MODELS.map((m, i) => (
            <button
              key={m.id}
              onClick={() => {
                setIndex(i);
                setPaused(true);
              }}
              aria-pressed={i === index}
              className={cn(
                "relative rounded-lg px-3.5 py-1.5 text-[0.8125rem] whitespace-nowrap transition-colors",
                i === index ? "text-charcoal" : "text-on-charcoal-muted hover:text-on-charcoal",
              )}
            >
              {i === index && (
                <motion.span layoutId="hero-model" className="bg-on-charcoal absolute inset-0 rounded-lg" />
              )}
              <span className="relative">{m.id}</span>
            </button>
          ))}
        </div>
        <div className="mt-4 h-12 md:h-7">
          <AnimatePresence mode="wait">
            <motion.p
              key={model.id}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.25 }}
              className="text-on-charcoal-muted text-sm"
            >
              Asks about <span className="text-on-charcoal">{model.asks}</span>. Tracks{" "}
              <span className="text-on-charcoal">{model.tracks}</span>.
            </motion.p>
          </AnimatePresence>
        </div>
      </div>
    </section>
  );
}

function RisingBars() {
  return (
    <span className="bg-primary flex size-[0.82em] items-end justify-center gap-[0.055em] rounded-[0.2em] p-[0.15em]" aria-hidden>
      {[0.28, 0.48, 0.7].map((h, i) => (
        <motion.span
          key={h}
          className="bg-on-charcoal w-[0.09em] rounded-[0.02em]"
          initial={{ height: 0 }}
          animate={{ height: `${h}em` }}
          transition={{ delay: 0.5 + i * 0.12, duration: 0.7 }}
        />
      ))}
    </span>
  );
}
