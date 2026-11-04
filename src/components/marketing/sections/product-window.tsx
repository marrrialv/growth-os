"use client";

import { motion } from "motion/react";
import { Check, Compass, Globe, ListChecks, MessagesSquare, PenLine } from "lucide-react";
import { SproutMark } from "@/components/sprout";
import { ScrollTilt } from "../fx";
import { cn } from "@/lib/utils";

const STAGES = [["Understand", true], ["Strategize", true], ["Create", true], ["Plan", false], ["Execute", false], ["Measure", false]] as const;

/** A scaled-down drawing of the app, using a fictional business and no results. */
export function ProductWindow() {
  return (
    <ScrollTilt className="mx-auto max-w-6xl px-3 md:px-8">
      <div className="bg-card overflow-hidden rounded-2xl border" style={{ boxShadow: "0 -30px 120px -30px rgb(184 242 78 / 0.28), 0 60px 120px -40px black" }}>
        <div className="flex items-center gap-2 border-b px-4 py-2.5">
          <SproutMark className="size-5" />
          <span className="text-[0.8125rem] font-medium">Fern House</span>
          <span className="text-muted-foreground ml-auto font-mono text-[0.625rem]">Illustration, fictional business</span>
        </div>
        <div className="grid md:grid-cols-[13rem_1fr]">
          <div className="hidden space-y-1 border-r p-3 md:block">
            {[[Globe, "Business Intelligence"], [PenLine, "Marketing Studio"], [MessagesSquare, "Growth Strategist"], [Compass, "Growth Planner"], [ListChecks, "Projects & Tasks"]].map(([Icon, label], i) => {
              const I = Icon as typeof Globe;
              return (
                <div key={label as string} className={cn("flex items-center gap-2 rounded-lg px-2 py-1.5 text-xs", i === 0 ? "bg-secondary" : "text-muted-foreground")}>
                  <I className={cn("size-3.5", i === 0 && "text-primary")} /> {label as string}
                </div>
              );
            })}
          </div>
          <div className="space-y-3 p-4 md:p-6">
            <p className="display text-2xl md:text-3xl">Good to see you.</p>
            <div className="grid grid-cols-3 gap-px overflow-hidden rounded-xl border bg-border lg:grid-cols-6">
              {STAGES.map(([name, done], i) => (
                <motion.div key={name} initial={{ opacity: 0, y: 8 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ delay: i * 0.07 }} className="bg-card flex items-center gap-1.5 p-2.5 text-xs">
                  <span className={cn("flex size-3.5 items-center justify-center rounded-full border", done && "bg-primary border-primary text-primary-foreground")}>
                    {done && <Check className="size-2" />}
                  </span>
                  {name}
                </motion.div>
              ))}
            </div>
            <div className="grid gap-3 md:grid-cols-[3fr_2fr]">
              <div className="grid-lines bg-charcoal rounded-xl p-4">
                <p className="text-on-charcoal-muted font-mono text-[0.625rem] uppercase">Suggested next step</p>
                <p className="mt-1 text-sm font-medium">Generate a growth plan</p>
                <p className="text-on-charcoal-muted mt-1 text-xs">Turn your recommendations into dated tasks.</p>
              </div>
              <div className="space-y-1.5 rounded-xl border p-3">
                {["Rewrite the headline", "Show pricing", "Add real proof"].map((t, i) => (
                  <motion.div key={t} initial={{ opacity: 0, x: -8 }} whileInView={{ opacity: 1, x: 0 }} viewport={{ once: true }} transition={{ delay: 0.4 + i * 0.1 }} className="flex items-center gap-2 text-xs">
                    <span className="border-input size-3 rounded-full border" /> {t}
                  </motion.div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </ScrollTilt>
  );
}
