"use client";

import { motion } from "motion/react";
import { Sprout } from "@/components/sprout";
import { GrowthField, Magnetic } from "../fx";
import { ArrowLink } from "../site-chrome";

const CREW = [
  { color: "var(--primary)", size: 64, mood: "happy" as const },
  { color: "#ff8a3d", size: 48, mood: "idle" as const },
  { color: "#69d2ff", size: 56, mood: "happy" as const },
  { color: "#ff86bd", size: 44, mood: "think" as const },
  { color: "#ffc978", size: 52, mood: "idle" as const },
];

export function FinalCta() {
  return (
    <section className="relative overflow-hidden px-5 pt-24 pb-40 text-center md:pt-36 md:pb-56">
      <div className="absolute inset-x-0 bottom-0 h-3/4 opacity-80"><GrowthField /></div>
      <div className="pointer-events-none relative z-10">
        <div className="pointer-events-auto mb-6 flex items-end justify-center gap-3">
          {CREW.map((c, i) => (
            <motion.div
              key={c.color}
              whileHover={{ y: -22, rotate: i % 2 ? 8 : -8 }}
              animate={{ y: [0, -8, 0] }}
              transition={{ y: { repeat: Infinity, duration: 2.4, delay: i * 0.22, ease: "easeInOut" }, type: "spring", stiffness: 500, damping: 12 }}
            >
              <Sprout size={c.size} color={c.color} mood={c.mood} />
            </motion.div>
          ))}
        </div>
        <h2 className="display text-[3.25rem] sm:text-[5rem] md:text-[7.5rem]">
          Go <span className="text-primary text-glow">grow.</span>
        </h2>
        <p className="text-muted-foreground mx-auto mt-5 max-w-md">Set up your workspace in a few minutes, then audit your site.</p>
        <div className="pointer-events-auto mt-8">
          <Magnetic><ArrowLink href="/signup" tone="forest" className="btn-glow">Start free</ArrowLink></Magnetic>
        </div>
      </div>
    </section>
  );
}
