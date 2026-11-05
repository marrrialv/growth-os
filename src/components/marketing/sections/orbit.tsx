"use client";

import { AnimatePresence, motion, useAnimationFrame, useInView } from "motion/react";
import { useReducedMotion } from "@/lib/use-reduced-motion";
import { BarChart3, Compass, Globe, MessagesSquare, PanelsTopLeft, PenLine } from "lucide-react";
import { useRef, useState } from "react";
import { Sprout } from "@/components/sprout";
import { cn } from "@/lib/utils";

const NODES = [
  { icon: Globe, name: "Audit", title: "An audit finds the weak spot", body: "Your page leads with the category, but your buyers come for a specific outcome. Now you know, and so does every other module." },
  { icon: MessagesSquare, name: "Strategist", title: "The Strategist explains why it matters", body: "Ask about the finding. The answer draws on your audit, goals and numbers, with its assumptions stated." },
  { icon: PenLine, name: "Marketing", title: "Marketing drafts new messaging", body: "Campaign copy starts from what the audit found, in your voice, for your audience." },
  { icon: PanelsTopLeft, name: "Conversion", title: "The page gets rewritten", body: "Structured landing-page copy, section by section, with tests worth running." },
  { icon: Compass, name: "Planner", title: "Recommendations become tasks", body: "Every plan becomes a project with priorities, dates and expected outcomes." },
  { icon: BarChart3, name: "Analytics", title: "You see what moved", body: "Enter your numbers and compare periods. The next round of advice starts from what really happened." },
];

const STEP_MS = 2600;
/** How far each dot sits behind the light, measured in steps around the circle. */
const COMET = [
  { offset: 0, r: 5, opacity: 1, glow: true },
  { offset: 0.1, r: 3, opacity: 0.5, glow: false },
  { offset: 0.2, r: 2, opacity: 0.25, glow: false },
];

const orbitPoint = (position: number, radius = 200) => {
  const angle = (position / NODES.length) * Math.PI * 2 - Math.PI / 2;
  return { x: 250 + Math.cos(angle) * radius, y: 250 + Math.sin(angle) * radius };
};
const wrap = (step: number) => ((step % NODES.length) + NODES.length) % NODES.length;

/**
 * The growth loop as an orbit: a comet circles the modules, and each one lights up as the
 * comet reaches it. One position drives both, so they can't drift apart.
 */
export function Orbit() {
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { margin: "-20%" });
  const reduced = useReducedMotion();
  const [active, setActive] = useState(0);
  const paused = useRef(false);
  const position = useRef(0);
  /** Where the comet is heading after a hover or click. Null while it circles normally. */
  const goal = useRef<number | null>(null);
  const dots = useRef<(SVGCircleElement | null)[]>([]);

  useAnimationFrame((_, delta) => {
    if (!inView || reduced) return;
    // Long gaps, such as returning to a hidden tab, shouldn't make the comet leap.
    const elapsed = Math.min(delta, 50);
    if (goal.current !== null) position.current += (goal.current - position.current) * (1 - Math.exp(-elapsed / 140));
    else if (!paused.current) {
      position.current += elapsed / STEP_MS;
      const step = wrap(Math.floor(position.current));
      if (step !== active) setActive(step);
    }
    COMET.forEach((dot, i) => {
      const point = orbitPoint(position.current - dot.offset);
      dots.current[i]?.setAttribute("cx", point.x.toFixed(2));
      dots.current[i]?.setAttribute("cy", point.y.toFixed(2));
    });
  });

  /** Sends the comet the short way round to a module, and holds it there. */
  const focus = (index: number) => {
    const here = goal.current ?? position.current;
    let distance = wrap(index - here);
    if (distance > NODES.length / 2) distance -= NODES.length;
    goal.current = Math.round(here + distance);
    setActive(index);
  };
  /** Carries on from the module it was held at. */
  const release = () => {
    if (paused.current || goal.current === null) return;
    position.current = goal.current;
    goal.current = null;
  };

  const node = NODES[active];

  return (
    <div ref={ref} className="grid items-center gap-10 lg:grid-cols-2">
      <div className="relative mx-auto aspect-square w-full max-w-[32rem]">
        <svg viewBox="0 0 500 500" className="absolute inset-0 size-full" aria-hidden>
          <circle cx="250" cy="250" r="200" fill="none" stroke="var(--border)" strokeWidth="1.5" strokeDasharray="3 7" />
          <circle cx="250" cy="250" r="130" fill="none" stroke="var(--border)" strokeWidth="1" opacity=".5" />
          {!reduced && (
            <g>
              {COMET.map((dot, i) => {
                const start = orbitPoint(-dot.offset);
                return (
                  <circle
                    key={dot.r}
                    ref={(el) => { dots.current[i] = el; }}
                    cx={start.x.toFixed(2)}
                    cy={start.y.toFixed(2)}
                    r={dot.r}
                    fill="var(--primary)"
                    opacity={dot.opacity}
                    style={dot.glow ? { filter: "drop-shadow(0 0 10px var(--primary))" } : undefined}
                  />
                );
              })}
            </g>
          )}
        </svg>
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2">
          <motion.div key={active} initial={{ scale: 0.86, rotate: -5 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: "spring", stiffness: 420, damping: 13 }}>
            <Sprout size={92} mood="happy" />
          </motion.div>
        </div>
        {NODES.map((n, i) => {
          const angle = (i / NODES.length) * Math.PI * 2 - Math.PI / 2;
          const on = i === active;
          return (
            <button
              key={n.name}
              onClick={() => { paused.current = true; focus(i); }}
              onMouseEnter={() => focus(i)}
              onMouseLeave={release}
              aria-pressed={on}
              style={{ left: `${50 + Math.cos(angle) * 40}%`, top: `${50 + Math.sin(angle) * 40}%` }}
              className="group absolute z-10 flex -translate-x-1/2 -translate-y-1/2 flex-col items-center gap-1"
            >
              <motion.span
                animate={{ scale: on ? 1.2 : 1 }}
                transition={{ type: "spring", stiffness: 420, damping: 18 }}
                className={cn("flex size-12 items-center justify-center rounded-2xl border transition-colors duration-200 md:size-14", on ? "bg-primary text-primary-foreground border-primary btn-glow" : "bg-card text-muted-foreground group-hover:text-foreground")}
              >
                <n.icon className="size-5" />
              </motion.span>
              <span className={cn("font-mono text-[0.6875rem]", on ? "text-primary" : "text-muted-foreground")}>{n.name}</span>
            </button>
          );
        })}
      </div>
      <div className="min-h-44">
        <p className="section-label">Step {active + 1} of {NODES.length}, then round again</p>
        <AnimatePresence mode="wait">
          <motion.div key={active} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} transition={{ duration: 0.22 }}>
            <h3 className="display mt-3 text-[1.9rem] md:text-[2.5rem]">{node.title}</h3>
            <p className="text-muted-foreground mt-3 max-w-md leading-relaxed">{node.body}</p>
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
  );
}
