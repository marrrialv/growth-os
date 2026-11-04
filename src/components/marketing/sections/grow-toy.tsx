"use client";

import { motion } from "motion/react";
import { Check } from "lucide-react";
import { useState } from "react";
import { Sprout } from "@/components/sprout";
import { leafBurst } from "@/lib/confetti";
import { cn } from "@/lib/utils";

const CHECKLIST = ["Run a website audit", "Rewrite the headline", "Enter your KPIs", "Launch one campaign", "Review what changed"];

const LEAVES = [
  { x: 150, y: 196, flip: false },
  { x: 150, y: 158, flip: true },
  { x: 150, y: 120, flip: false },
  { x: 150, y: 84, flip: true },
];

/** A toy: every ticked task grows the plant. It's plainly a toy, and the caption says so. */
export function GrowToy() {
  const [done, setDone] = useState<number[]>([]);
  const level = done.length;
  const stem = 236 - level * 38;

  return (
    <div className="grid items-center gap-8 md:grid-cols-2">
      <ul className="space-y-2">
        {CHECKLIST.map((item, i) => {
          const on = done.includes(i);
          return (
            <li key={item}>
              <motion.button
                whileTap={{ scale: 0.97 }}
                aria-pressed={on}
                onClick={(e) => {
                  const next = on ? done.filter((d) => d !== i) : [...done, i];
                  setDone(next);
                  if (!on && next.length === CHECKLIST.length) leafBurst(e.clientX, e.clientY, 60);
                }}
                className={cn("flex w-full items-center gap-3 rounded-xl border p-3.5 text-left transition-colors", on ? "border-primary bg-forest-soft" : "bg-card hover:border-input")}
              >
                <span className={cn("flex size-5 items-center justify-center rounded-full border transition-colors", on ? "bg-primary border-primary text-primary-foreground" : "border-input")}>
                  {on && <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ type: "spring", stiffness: 600, damping: 20 }}><Check className="size-3" /></motion.span>}
                </span>
                <span className={cn("text-sm", on && "font-medium")}>{item}</span>
              </motion.button>
            </li>
          );
        })}
      </ul>
      <div className="panel dot-bg relative mx-auto h-[23rem] w-full max-w-sm overflow-hidden">
        <svg viewBox="0 0 300 320" className="absolute inset-0 size-full" aria-hidden>
          <motion.line x1="150" x2="150" y1="250" animate={{ y2: level === 0 ? 250 : stem }} transition={{ type: "spring", stiffness: 120, damping: 14 }} stroke="#7cc21a" strokeWidth="6" strokeLinecap="round" />
          {LEAVES.map((leaf, i) => (
            <motion.path
              key={i}
              d={leaf.flip ? "M0 0C-8-24-36-30-58-24C-52-4-26 8 0 0Z" : "M0 0C8-24 36-30 58-24C52-4 26 8 0 0Z"}
              fill="var(--primary)"
              initial={false}
              animate={{ scale: level > i ? 1 : 0, rotate: level > i ? 0 : leaf.flip ? 40 : -40 }}
              transition={{ type: "spring", stiffness: 240, damping: 11 }}
              style={{ x: leaf.x, y: leaf.y, originX: 0, originY: 0 }}
            />
          ))}
          {level === CHECKLIST.length && (
            <motion.g initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ type: "spring", stiffness: 260, damping: 9 }} style={{ x: 150, y: 44, originX: 0, originY: 0 }}>
              {[0, 72, 144, 216, 288].map((r) => (
                <ellipse key={r} rx="10" ry="19" cy="-17" fill="#ff86bd" transform={`rotate(${r})`} />
              ))}
              <circle r="9" fill="#ff8a3d" />
            </motion.g>
          )}
        </svg>
        <div className="bg-secondary absolute inset-x-0 bottom-0 h-10" aria-hidden />
        <div className="absolute bottom-4 left-1/2 -translate-x-1/2">
          <Sprout size={58} mood={level === CHECKLIST.length ? "happy" : level > 0 ? "idle" : "think"} />
        </div>
        <span className="text-muted-foreground absolute top-3 left-3 font-mono text-[0.6875rem]">growth: {level}/{CHECKLIST.length}</span>
      </div>
    </div>
  );
}
