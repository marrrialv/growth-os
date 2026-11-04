"use client";

import { motion, useMotionValue, useMotionValueEvent, useScroll, useSpring, useTransform } from "motion/react";
import { Check } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Sprout } from "@/components/sprout";
import { useReducedMotion } from "@/lib/use-reduced-motion";
import { cn } from "@/lib/utils";
import { Eyebrow, Magnetic } from "../fx";
import { ArrowLink } from "../site-chrome";

const QUESTIONS = [
  { text: "Where do I even start?", x: "4%", y: "2%", r: -5 },
  { text: "Do I need TikTok?", x: "52%", y: "0%", r: 4 },
  { text: "What do I post?", x: "66%", y: "40%", r: -3 },
  { text: "Do I need ads?", x: "0%", y: "58%", r: 3 },
  { text: "What even is a funnel?", x: "28%", y: "34%", r: -2 },
  { text: "Am I too late?", x: "42%", y: "70%", r: 5 },
];

const STEPS = ["Say what you do in one sentence", "Talk to 5 real people", "Make one simple page", "Pick one platform", "Publish your first 3 posts", "See what worked"];

const TANGLE = "M20 150C80 20 150 280 210 130S120 10 280 90 200 290 330 190 420 20 460 160 380 290 520 200 600 40 660 130 560 280 720 170 790 90 780 150";

/** Scrolling untangles the mess of questions into one clear path, with Sprout walking along it. */
export function LostSection() {
  const ref = useRef<HTMLElement>(null);
  const reduced = useReducedMotion();
  const stage = useRef<HTMLDivElement>(null);
  // Most screens pin the section and scrub through it. Very short windows scroll normally, so the path plays as it crosses the screen.
  const pinned = useScroll({ target: ref, offset: ["start start", "end end"] });
  const inline = useScroll({ target: stage, offset: ["start 0.9", "end 0.5"] });
  const isDesktop = useMotionValue(1);
  useEffect(() => {
    const query = window.matchMedia("(min-height: 600px)");
    const update = () => isDesktop.set(query.matches ? 1 : 0);
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, [isDesktop]);
  const scrollYProgress = useTransform(() => (isDesktop.get() ? pinned.scrollYProgress.get() : inline.scrollYProgress.get()));
  const smooth = useSpring(scrollYProgress, { stiffness: 90, damping: 22 });
  const [progress, setProgress] = useState(0);
  useMotionValueEvent(smooth, "change", setProgress);
  const shown = reduced ? 1 : progress;

  const tangleOpacity = useTransform(smooth, [0.15, 0.4], [1, 0]);
  const pathLength = useTransform(smooth, [0.3, 0.92], [0, 1]);
  const sproutX = useTransform(smooth, [0.3, 0.92], ["0%", "100%"]);
  const questionsOpacity = useTransform(smooth, [0.12, 0.36], [1, 0]);
  const stepsReached = Math.floor(((shown - 0.3) / 0.62) * STEPS.length + 0.5);

  return (
    <section id="start-here" ref={ref} className="pin:h-[400vh] relative h-auto scroll-mt-20">
      <div className="pin:sticky pin:top-0 pin:h-dvh pin:py-0 pin:pt-20 flex items-center overflow-hidden py-16">
        <div className="mx-auto w-full max-w-6xl px-5 md:px-8">
          <div className="max-w-4xl">
            <Eyebrow>Just launching?</Eyebrow>
            <h2 className="display roomy:mt-4 roomy:text-[3.5rem] mt-2 text-[1.9rem] md:text-[2.5rem]">
              No idea where to start with marketing? <span className="text-primary text-glow">Start here.</span>
            </h2>
            <p className="text-muted-foreground roomy:hidden mt-2 max-w-3xl text-[0.9375rem] leading-relaxed md:text-base">
              No experience needed. We&apos;ll tell you what to do first, then what to do next.
            </p>
            <p className="text-muted-foreground roomy:block mt-4 hidden max-w-3xl text-[1.0625rem] leading-relaxed">
              You built something, or you&apos;re about to, and now everyone says you need &quot;marketing&quot;. If that feels like a foreign language, you&apos;re exactly who this is for. No experience needed. We&apos;ll tell you what to do first, then what to do next.
            </p>
          </div>

          <div ref={stage} className="roomy:mt-6 roomy:h-[19rem] relative mt-3 h-[19.5rem] sm:h-72 md:h-60">
            {!reduced && (
              <>
                <motion.svg viewBox="0 0 800 300" preserveAspectRatio="none" className="absolute inset-x-0 top-0 h-[calc(100%-11.5rem)] w-full sm:h-[calc(100%-9.5rem)] md:h-[calc(100%-7.5rem)]" style={{ opacity: tangleOpacity }} aria-hidden>
                  <path d={TANGLE} fill="none" stroke="var(--muted-foreground)" strokeWidth="2.5" strokeLinecap="round" strokeDasharray="4 7" vectorEffect="non-scaling-stroke" />
                </motion.svg>
                <motion.div className="absolute inset-x-0 top-0 h-[calc(100%-11.5rem)] sm:h-[calc(100%-9.5rem)] md:h-[calc(100%-7.5rem)]" style={{ opacity: questionsOpacity }} aria-hidden>
                  {QUESTIONS.map((q, i) => (
                    <motion.span
                      key={q.text}
                      animate={{ y: [0, -9, 0] }}
                      transition={{ repeat: Infinity, duration: 3 + i * 0.4, ease: "easeInOut" }}
                      style={{ left: q.x, top: q.y, rotate: q.r }}
                      className="bg-popover text-muted-foreground absolute rounded-2xl rounded-bl-sm border px-3 py-1.5 text-xs whitespace-nowrap shadow-[var(--shadow-float)] md:text-sm"
                    >
                      {q.text}
                    </motion.span>
                  ))}
                </motion.div>
              </>
            )}

            <div className="absolute inset-x-0 bottom-0">
              <div className="relative h-14">
                <div className="bg-border absolute inset-x-0 bottom-3 h-1 rounded-full" />
                <motion.div className="bg-primary absolute bottom-3 left-0 h-1 w-full origin-left rounded-full shadow-[0_0_14px_var(--primary)]" style={reduced ? undefined : { scaleX: pathLength }} />
                {!reduced && (
                  <div className="absolute inset-x-6 bottom-3">
                    <motion.div style={{ x: sproutX }}>
                      <Sprout size={44} mood="happy" className="-translate-x-1/2" />
                    </motion.div>
                  </div>
                )}
              </div>
              <ol className="mt-2 grid grid-cols-2 gap-x-3 gap-y-3 sm:grid-cols-3 md:grid-cols-6">
                {STEPS.map((step, i) => {
                  const on = reduced || i < stepsReached;
                  return (
                    <li key={step} className="flex items-start gap-2 text-xs md:text-[0.8125rem]">
                      <motion.span animate={{ scale: on ? 1 : 0.85 }} transition={{ type: "spring", stiffness: 500, damping: 16 }} className={cn("flex size-5 shrink-0 items-center justify-center rounded-full border font-mono text-[0.625rem] transition-colors", on ? "bg-primary border-primary text-primary-foreground" : "text-muted-foreground")}>
                        {on ? <Check className="size-3" /> : i + 1}
                      </motion.span>
                      <span className={cn("leading-snug transition-colors", !on && "text-muted-foreground")}>{step}</span>
                    </li>
                  );
                })}
              </ol>
            </div>
          </div>

          <div className="roomy:mt-8 mt-4 flex flex-wrap items-center gap-4">
            <Magnetic><ArrowLink href="/signup?path=beginner" tone="forest" className="btn-glow">Show me where to start</ArrowLink></Magnetic>
            <p className="text-muted-foreground roomy:block hidden max-w-xs text-sm">Free to start, in plain English, including what you can safely ignore.</p>
          </div>
        </div>
      </div>
    </section>
  );
}
