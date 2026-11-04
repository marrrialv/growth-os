"use client";

import { AnimatePresence, motion, useMotionValueEvent, useScroll, useTransform } from "motion/react";
import { Lock } from "lucide-react";
import { useRef, useState } from "react";
import { Eyebrow } from "../fx";
import { cn } from "@/lib/utils";

const STEPS = [
  { title: "It reads what's really there.", body: "Growth OS opens your public pages and pulls out the headline, calls to action, navigation, trust signals, pricing and SEO basics." },
  { title: "It tells you how it knows.", body: "Everything it saw on the page is marked verified. Anything it's inferring is marked as an assumption, so you know what to trust." },
  { title: "It tells you what to do.", body: "Findings become prioritized recommendations, each with steps, assumptions and a way to measure it. One click makes any of them a task." },
];

const TAGS = [
  { at: 0.14, y: "6%", side: "right", tone: "bg-forest-soft text-forest-ink", label: "Verified", text: "Headline names the product, not the outcome" },
  { at: 0.3, y: "30%", side: "right", tone: "bg-forest-soft text-forest-ink", label: "Verified", text: "The only call to action is \"Learn more\"" },
  { at: 0.46, y: "60%", side: "left", tone: "bg-amber-soft text-amber-ink", label: "Assumption", text: "Visitors may not see why it beats big-box stores" },
  { at: 0.62, y: "80%", side: "right", tone: "bg-forest-soft text-forest-ink", label: "Verified", text: "No pricing shown or linked" },
];

/** A sticky, scroll-driven walkthrough: a laser reads a fictional page while findings pop out. */
export function Scanner() {
  const ref = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start start", "end end"] });
  const [progress, setProgress] = useState(0);
  useMotionValueEvent(scrollYProgress, "change", setProgress);
  const laser = useTransform(scrollYProgress, [0.02, 0.72], ["0%", "100%"]);
  const step = progress < 0.36 ? 0 : progress < 0.74 ? 1 : 2;

  return (
    <section ref={ref} className="relative h-[320vh]">
      <div className="sticky top-0 flex h-dvh items-center overflow-hidden">
        <div className="mx-auto grid w-full max-w-6xl items-center gap-6 px-5 md:grid-cols-[2fr_3fr] md:gap-14 md:px-8">
          <div>
            <Eyebrow>Business intelligence</Eyebrow>
            <div className="relative mt-4 min-h-44 md:min-h-64">
              <AnimatePresence mode="wait" initial={false}>
                <motion.div key={step} initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -14 }} transition={{ duration: 0.3 }}>
                  <h2 className="display text-[2.1rem] md:text-[3.25rem]">{STEPS[step].title}</h2>
                  <p className="text-muted-foreground mt-3 max-w-md text-sm leading-relaxed md:mt-5 md:text-base">{STEPS[step].body}</p>
                </motion.div>
              </AnimatePresence>
            </div>
            <div className="mt-3 flex gap-1.5" aria-hidden>
              {STEPS.map((s, i) => (
                <span key={s.title} className={cn("h-1 w-10 rounded-full transition-colors duration-300", i <= step ? "bg-primary" : "bg-secondary")} />
              ))}
            </div>
          </div>

          <div className="relative">
            <div className="panel theme-ivory relative overflow-hidden" style={{ boxShadow: "0 40px 100px -30px rgb(184 242 78 / 0.25)" }}>
              <div className="flex items-center gap-1.5 border-b px-3 py-2">
                <span className="bg-input size-2.5 rounded-full" />
                <span className="bg-input size-2.5 rounded-full" />
                <span className="bg-input size-2.5 rounded-full" />
                <span className="bg-muted text-muted-foreground ml-2 flex items-center gap-1 rounded-md px-2 py-0.5 font-mono text-[0.6875rem]"><Lock className="size-2.5" /> fernhouse.example</span>
                <span className="text-muted-foreground ml-auto hidden text-[0.625rem] sm:block">Fictional business</span>
              </div>
              <div className="relative h-[19rem] space-y-4 p-5 md:h-[25rem] md:p-8">
                <p className="display text-2xl md:text-3xl">Modular shelving systems</p>
                <div className="space-y-1.5"><div className="bg-secondary h-2 w-4/5 rounded" /><div className="bg-secondary h-2 w-3/5 rounded" /></div>
                <span className="border-input inline-block rounded-lg border px-3 py-1.5 text-xs">Learn more</span>
                <div className="grid grid-cols-3 gap-2 pt-2">
                  {[0, 1, 2].map((i) => (<div key={i} className="bg-secondary h-16 rounded-lg md:h-24" />))}
                </div>
                <div className="space-y-1.5"><div className="bg-secondary h-2 w-full rounded" /><div className="bg-secondary h-2 w-2/3 rounded" /></div>
                <motion.div style={{ top: laser }} className="absolute inset-x-0 h-px" aria-hidden>
                  <div className="h-0.5 bg-[#7cc21a] shadow-[0_0_24px_6px_rgb(184,242,78,0.7)]" />
                  <div className="h-14 -translate-y-14 bg-gradient-to-t from-[rgb(184,242,78,0.24)] to-transparent" />
                </motion.div>
              </div>
            </div>
            {TAGS.map((tag) => (
              <AnimatePresence key={tag.text}>
                {progress >= tag.at && (
                  <motion.div
                    initial={{ opacity: 0, scale: 0.8, x: tag.side === "left" ? -18 : 18 }}
                    animate={{ opacity: 1, scale: 1, x: 0 }}
                    exit={{ opacity: 0, scale: 0.9 }}
                    transition={{ type: "spring", stiffness: 380, damping: 22 }}
                    style={{ top: tag.y }}
                    className={cn("bg-popover absolute z-10 w-52 rounded-xl border p-2.5 shadow-[var(--shadow-float)] md:w-60", tag.side === "left" ? "left-1 md:-left-10" : "right-1 md:-right-8")}
                  >
                    <span className={cn("rounded-md px-1.5 py-0.5 text-[0.625rem] font-medium", tag.tone)}>{tag.label}</span>
                    <p className="mt-1.5 text-xs leading-snug">{tag.text}</p>
                  </motion.div>
                )}
              </AnimatePresence>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
