"use client";

import { AnimatePresence, motion, useInView } from "motion/react";
import { useReducedMotion } from "@/lib/use-reduced-motion";
import { Check, ListPlus, RotateCcw } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Sprout } from "@/components/sprout";
import { leafBurst } from "@/lib/confetti";

const SCRIPT = [
  { from: "you", text: "People sign up, but most never send their first invoice. What should I fix first?" },
  { from: "os", text: "Start with setup. Your profile says freelancers sign up to get paid faster, but new accounts are asked for tax and branding details before they can send anything. That's the likeliest place they stall." },
  { from: "you", text: "Why not run more ads instead?" },
  { from: "os", text: "More signups would hit the same wall. I'd let people send one invoice first and fill in details later, then test ads. This assumes setup is where they stop, so check where new accounts drop off before rebuilding it." },
];

/** A scripted conversation that plays when scrolled into view. It's labeled as an example on the page. */
export function ChatDemo() {
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { once: true, margin: "-25%" });
  const reduced = useReducedMotion();
  const [progress, setCount] = useState(0);
  const count = reduced && inView ? SCRIPT.length + 1 : progress;
  const [typing, setTyping] = useState(false);
  const [added, setAdded] = useState(false);
  const [run, setRun] = useState(0);

  useEffect(() => {
    if (!inView || reduced) return;
    let cancelled = false;
    const timers: ReturnType<typeof setTimeout>[] = [];
    const wait = (ms: number) => new Promise<void>((resolve) => timers.push(setTimeout(resolve, ms)));
    (async () => {
      for (let i = 0; i <= SCRIPT.length; i++) {
        if (i < SCRIPT.length && SCRIPT[i].from === "os") {
          setTyping(true);
          await wait(1100);
          if (cancelled) return;
          setTyping(false);
        }
        setCount(i + 1);
        await wait(i === SCRIPT.length ? 0 : 900);
        if (cancelled) return;
      }
    })();
    return () => {
      cancelled = true;
      timers.forEach(clearTimeout);
    };
  }, [inView, reduced, run]);

  return (
    <div ref={ref} className="panel relative overflow-hidden p-4 md:p-6">
      <div className="mb-4 flex items-center justify-between">
        <span className="text-muted-foreground font-mono text-[0.6875rem]">Example conversation, fictional business</span>
        <button
          onClick={() => { setCount(0); setAdded(false); setRun((r) => r + 1); }}
          className="text-muted-foreground hover:text-foreground inline-flex items-center gap-1 text-xs transition-colors"
        >
          <RotateCcw className="size-3" /> Replay
        </button>
      </div>
      <div className="flex min-h-[27rem] flex-col justify-end gap-3">
        <AnimatePresence initial={false}>
          {SCRIPT.slice(0, count).map((message) => (
            <motion.div
              key={message.text}
              layout
              initial={{ opacity: 0, y: 16, scale: 0.94 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              transition={{ type: "spring", stiffness: 340, damping: 24 }}
              className={message.from === "you" ? "bg-primary text-primary-foreground ml-auto max-w-[82%] rounded-2xl rounded-br-md px-3.5 py-2 text-sm" : "bg-muted mr-auto max-w-[88%] rounded-2xl rounded-bl-md px-3.5 py-2 text-sm leading-relaxed"}
            >
              {message.text}
            </motion.div>
          ))}
          {typing && (
            <motion.div key="typing" layout initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="flex items-center gap-2">
              <Sprout size={26} mood="think" track={false} />
              <span className="bg-muted flex gap-1 rounded-full px-3 py-2.5">
                {[0, 1, 2].map((i) => (
                  <motion.span key={i} className="bg-muted-foreground size-1.5 rounded-full" animate={{ y: [0, -4, 0] }} transition={{ repeat: Infinity, duration: 0.7, delay: i * 0.12 }} />
                ))}
              </span>
            </motion.div>
          )}
          {count > SCRIPT.length && (
            <motion.div key="rec" layout initial={{ opacity: 0, y: 20, scale: 0.95 }} animate={{ opacity: 1, y: 0, scale: 1 }} transition={{ type: "spring", stiffness: 300, damping: 22 }} className="bg-card rounded-xl border p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm font-medium">Let new users send an invoice before setup</p>
                <span className="bg-amber-soft text-amber-ink rounded-md px-1.5 py-0.5 text-[0.6875rem] font-medium">High</span>
              </div>
              <p className="text-muted-foreground mt-1 text-xs">Measure: share of new signups who send a first invoice within a day</p>
              <button
                disabled={added}
                onClick={(e) => {
                  setAdded(true);
                  leafBurst(e.clientX, e.clientY);
                }}
                className="bg-primary text-primary-foreground mt-3 inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-xs font-medium transition-transform active:scale-95 disabled:opacity-80"
              >
                {added ? <><Check className="size-3.5" /> In your tasks</> : <><ListPlus className="size-3.5" /> Add to tasks</>}
              </button>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
