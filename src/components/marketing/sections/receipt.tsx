"use client";

import { motion, useScroll, useTransform } from "motion/react";
import { useReducedMotion } from "@/lib/use-reduced-motion";
import { useRef } from "react";
import { WORKFLOW_CREDITS } from "@/lib/billing/plans";

/** A receipt that prints as you scroll, listing what AI work really costs in credits. */
export function Receipt() {
  const ref = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start 85%", "center center"] });
  const y = useTransform(scrollYProgress, [0, 1], ["-88%", "0%"]);
  const reduced = useReducedMotion();

  return (
    <div ref={ref} className="mx-auto w-full max-w-sm">
      <div className="bg-charcoal-soft border-charcoal-line relative z-10 h-4 rounded-full border shadow-lg" aria-hidden />
      <div className="-mt-2 overflow-hidden px-3">
        <motion.div style={reduced ? undefined : { y }} className="theme-ivory px-5 pt-7 pb-5 font-mono text-[0.8125rem]">
          <p className="text-center text-xs tracking-[0.2em]">GROWTH OS</p>
          <p className="text-muted-foreground mt-1 text-center text-[0.6875rem]">what your credits buy</p>
          <div className="my-4 border-t border-dashed border-current opacity-30" />
          <ul className="space-y-1.5">
            {WORKFLOW_CREDITS.map((w) => (
              <li key={w.id} className="flex items-baseline gap-2">
                <span>{w.label}</span>
                <span className="flex-1 translate-y-[-3px] border-b border-dotted border-current opacity-30" />
                <span>{w.credits}</span>
              </li>
            ))}
          </ul>
          <div className="my-4 border-t border-dashed border-current opacity-30" />
          <div className="flex justify-between font-semibold"><span>Failed runs</span><span>0</span></div>
          <div className="mt-1 flex justify-between font-semibold"><span>Surprise charges</span><span>0</span></div>
          <div aria-hidden className="mt-4 h-9 bg-[repeating-linear-gradient(90deg,#1c211b_0,#1c211b_2px,transparent_2px,transparent_5px,#1c211b_5px,#1c211b_6px,transparent_6px,transparent_10px)]" />
          <p className="text-muted-foreground mt-2 text-center text-[0.625rem]">thank you for growing responsibly</p>
        </motion.div>
      </div>
    </div>
  );
}
