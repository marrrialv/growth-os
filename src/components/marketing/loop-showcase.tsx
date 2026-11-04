"use client";

import { AnimatePresence, motion } from "motion/react";
import { Check, CircleDashed, Globe, LineChart, ListChecks, MessagesSquare, PenLine, PanelsTopLeft } from "lucide-react";
import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";

/**
 * The product's core idea as an interactive walkthrough. The panels use a fictional
 * example business and are labeled as illustrations, so no results are implied.
 */

const STEPS = [
  { id: "audit", icon: Globe, module: "Business Intelligence", title: "An audit finds the weak spot", body: "Growth OS reads your public pages and reports what it actually saw, separate from what it's assuming." },
  { id: "strategy", icon: MessagesSquare, module: "Growth Strategist", title: "The strategist explains why it matters", body: "Ask about the finding. The answer draws on your audit, goals and numbers, with its assumptions stated." },
  { id: "marketing", icon: PenLine, module: "Marketing Studio", title: "Marketing drafts new messaging", body: "Campaign copy starts from what the audit found, in your voice, for your audience." },
  { id: "conversion", icon: PanelsTopLeft, module: "Conversion Studio", title: "The page gets rewritten", body: "Structured landing-page copy, section by section, ready to paste, with tests worth running." },
  { id: "plan", icon: ListChecks, module: "Growth Planner", title: "Recommendations become tasks", body: "Any recommendation turns into a task with an owner-ready description, priority and due date." },
  { id: "measure", icon: LineChart, module: "Analytics", title: "You see what moved", body: "Enter your numbers and compare periods. The next round of advice starts from what really happened." },
];

const DURATION = 5200;

export function LoopShowcase() {
  const [active, setActive] = useState(0);
  const [auto, setAuto] = useState(true);

  useEffect(() => {
    if (!auto) return;
    const timer = setTimeout(() => setActive((a) => (a + 1) % STEPS.length), DURATION);
    return () => clearTimeout(timer);
  }, [active, auto]);

  return (
    <div className="grid gap-8 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-14">
      <ol className="relative">
        {STEPS.map((step, i) => {
          const isActive = i === active;
          const isPast = i < active;
          return (
            <li key={step.id} className="relative pb-1 pl-9">
              {i < STEPS.length - 1 && (
                <span className="bg-border absolute top-7 bottom-0 left-[0.8125rem] w-px">
                  <motion.span
                    className="bg-primary absolute inset-x-0 top-0"
                    initial={false}
                    animate={{ height: isPast ? "100%" : "0%" }}
                    transition={{ duration: 0.4 }}
                  />
                </span>
              )}
              <span
                className={cn(
                  "absolute top-2.5 left-0 flex size-[1.6875rem] items-center justify-center rounded-lg border transition-colors duration-300",
                  isActive ? "bg-primary border-primary text-primary-foreground" : isPast ? "bg-forest-soft border-forest-soft text-forest-ink" : "bg-card text-muted-foreground",
                )}
              >
                <step.icon className="size-3.5" />
              </span>
              <button
                onClick={() => {
                  setActive(i);
                  setAuto(false);
                }}
                aria-current={isActive ? "step" : undefined}
                className="w-full py-2.5 text-left"
              >
                <span className={cn("block text-[0.9375rem] font-medium transition-colors", !isActive && "text-muted-foreground hover:text-foreground")}>
                  {step.title}
                </span>
                <AnimatePresence initial={false}>
                  {isActive && (
                    <motion.span
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: "auto", opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      className="text-muted-foreground block overflow-hidden text-sm leading-relaxed"
                    >
                      <span className="block pt-1.5 pb-2">{step.body}</span>
                    </motion.span>
                  )}
                </AnimatePresence>
              </button>
            </li>
          );
        })}
      </ol>

      <div className="bg-secondary/60 relative min-h-[27rem] overflow-hidden rounded-2xl border p-4 md:p-7">
        <div className="mb-4 flex items-center justify-between">
          <span className="section-label">{STEPS[active].module}</span>
          <span className="text-muted-foreground text-[0.6875rem]">Illustration with a fictional business</span>
        </div>
        <AnimatePresence mode="wait">
          <motion.div
            key={STEPS[active].id}
            initial={{ opacity: 0, y: 14, scale: 0.985 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.32 }}
          >
            <Panel id={STEPS[active].id} />
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
  );
}

function Tag({ tone, children }: { tone: "verified" | "assumption"; children: React.ReactNode }) {
  return (
    <span className={cn("rounded-md px-1.5 py-0.5 text-[0.6875rem] font-medium", tone === "verified" ? "bg-forest-soft text-forest-ink" : "bg-amber-soft text-amber-ink")}>
      {children}
    </span>
  );
}

function Panel({ id }: { id: string }) {
  const shell = "panel p-4 md:p-5";
  switch (id) {
    case "audit":
      return (
        <div className={shell}>
          <p className="text-sm font-medium">Audit: fernhouse.example</p>
          <ul className="mt-3 divide-y text-[0.8125rem]">
            {[
              ["verified", "The headline describes the product, not the outcome: \"Modular shelving systems\"."],
              ["verified", "No pricing is shown or linked on the homepage."],
              ["verified", "The only call to action is \"Learn more\"."],
              ["assumption", "First-time visitors may not see why this beats a big-box option."],
            ].map(([tone, text]) => (
              <li key={text} className="flex items-start gap-3 py-2.5">
                <span className="w-[4.5rem] shrink-0"><Tag tone={tone as "verified"}>{tone === "verified" ? "Verified" : "Assumption"}</Tag></span>
                <span className="leading-snug">{text}</span>
              </li>
            ))}
          </ul>
        </div>
      );
    case "strategy":
      return (
        <div className="space-y-3">
          <div className="bg-charcoal text-on-charcoal ml-auto w-fit max-w-[80%] rounded-xl px-3.5 py-2 text-[0.8125rem]">
            Why does the headline matter that much?
          </div>
          <div className={shell}>
            <p className="text-[0.8125rem] leading-relaxed">
              Your audit shows the page leads with the category. Your profile says buyers come for small-space solutions, but that isn&apos;t mentioned until far down the page.
            </p>
            <div className="mt-3 rounded-lg border p-3">
              <p className="text-[0.8125rem] font-medium">Lead with the small-space outcome</p>
              <dl className="text-muted-foreground mt-1.5 grid grid-cols-[4.5rem_1fr] gap-x-2 gap-y-1 text-xs">
                <dt>Priority</dt><dd className="text-foreground">High</dd>
                <dt>Assumes</dt><dd className="text-foreground">Small-space buyers are the main segment</dd>
                <dt>Measure</dt><dd className="text-foreground">Add-to-cart rate from the homepage</dd>
              </dl>
            </div>
          </div>
        </div>
      );
    case "marketing":
      return (
        <div className={shell}>
          <div className="flex flex-wrap gap-1.5 text-xs">
            {["Meta ads", "Small-space buyers", "Warm and personal"].map((c) => (
              <span key={c} className="bg-muted rounded-md px-2 py-1">{c}</span>
            ))}
          </div>
          <div className="mt-4 space-y-3 text-[0.8125rem]">
            {[
              ["Variation 1", "Your studio has more wall than you think. Shelving that fits the room you have."],
              ["Variation 2", "Small room, big library. Modular shelves that grow one panel at a time."],
            ].map(([label, text]) => (
              <div key={label} className="rounded-lg border p-3">
                <p className="section-label">{label}</p>
                <p className="mt-1 leading-relaxed">{text}</p>
              </div>
            ))}
          </div>
        </div>
      );
    case "conversion":
      return (
        <div className={cn(shell, "space-y-2")}>
          {[
            ["Hero", "Shelving that fits the room you actually have"],
            ["How it works", "Measure, choose your panels, click together"],
            ["Proof", "[real customer photo and quote]"],
            ["Close", "Design your wall in five minutes"],
          ].map(([section, copy], i) => (
            <div key={section} className={cn("rounded-lg border p-3", i === 0 && "bg-muted/60 py-5")}>
              <p className="section-label">{section}</p>
              <p className={cn("mt-1 text-[0.8125rem]", i === 0 && "display text-xl")}>{copy}</p>
            </div>
          ))}
        </div>
      );
    case "plan":
      return (
        <div className={shell}>
          <p className="text-sm font-medium">7-day plan</p>
          <ul className="mt-3 space-y-1.5 text-[0.8125rem]">
            {[
              [true, "Publish the new hero section", "Conversion"],
              [true, "Add pricing to the homepage", "Conversion"],
              [false, "Launch two Meta variations", "Marketing"],
              [false, "Record baseline add-to-cart rate", "Analytics"],
            ].map(([done, title, module]) => (
              <li key={title as string} className="flex items-center gap-2.5 rounded-lg border p-2.5">
                {done ? <Check className="text-primary size-4" /> : <CircleDashed className="text-muted-foreground size-4" />}
                <span className={cn("flex-1", done && "text-muted-foreground line-through")}>{title}</span>
                <span className="text-muted-foreground text-xs">{module}</span>
              </li>
            ))}
          </ul>
        </div>
      );
    default:
      return (
        <div className={shell}>
          <p className="text-sm font-medium">Add-to-cart rate</p>
          <svg viewBox="0 0 400 130" className="mt-3 w-full" role="img" aria-label="Illustrative line chart">
            <path d="M0 110 H400 M0 70 H400 M0 30 H400" stroke="var(--border)" strokeWidth="1" />
            <motion.path
              d="M0 96 L70 92 L140 94 L210 72 L280 60 L340 52 L400 44"
              fill="none"
              stroke="var(--primary)"
              strokeWidth="2"
              strokeLinecap="round"
              initial={{ pathLength: 0 }}
              animate={{ pathLength: 1 }}
              transition={{ duration: 1.1 }}
            />
          </svg>
          <p className="text-muted-foreground mt-3 text-xs">Example shape only. Your charts show the numbers you enter, and nothing else.</p>
        </div>
      );
  }
}
