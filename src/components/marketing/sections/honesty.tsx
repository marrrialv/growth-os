"use client";

import { motion, useInView } from "motion/react";
import { useRef } from "react";

const ROWS = ["Invent your customer numbers", "Promise guaranteed growth", "Make up competitor pricing", "Write fake testimonials", "Pass guesses off as facts", "Charge you for failed runs"];

function Row({ text, index }: { text: string; index: number }) {
  const ref = useRef<HTMLLIElement>(null);
  const inView = useInView(ref, { once: true, margin: "-12%" });
  return (
    <li ref={ref} className="relative w-fit">
      <span className="display text-[1.9rem] sm:text-[3rem] md:text-[4rem]">{text}</span>
      <motion.span
        aria-hidden
        initial={{ scaleX: 0 }}
        animate={{ scaleX: inView ? 1 : 0 }}
        transition={{ delay: 0.25 + index * 0.05, duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
        className="bg-destructive absolute top-[56%] -right-1 -left-1 h-[0.09em] min-h-1 origin-left rounded-full"
      />
    </li>
  );
}

export function Honesty() {
  return (
    <ul className="space-y-1">
      {ROWS.map((row, i) => (<Row key={row} text={row} index={i} />))}
    </ul>
  );
}
