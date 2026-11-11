"use client";

import { motion, useInView } from "motion/react";
import { useRef, useState } from "react";
import { useTypewriter } from "../fx";
import { cn } from "@/lib/utils";

const SCOPES = ["profile", "knowledge", "brand", "decisions", "goals", "audit", "competitors", "marketing", "recommendations", "experiments", "metrics", "plan", "tasks", "documents"];

/**
 * The real context scopes each workflow declares in src/lib/ai/workflows (strategist_chat,
 * marketing_generate, pricing_advisor, conversion_studio, growth_plan). Keep these in step,
 * since the page presents them as accurate. A unit test checks they match.
 */
export const WORKFLOWS: Record<string, string[]> = {
  strategist: ["profile", "knowledge", "decisions", "goals", "audit", "competitors", "marketing", "recommendations", "experiments", "metrics", "plan", "tasks", "documents"],
  marketing: ["profile", "brand", "knowledge", "goals", "audit", "marketing", "documents"],
  pricing: ["profile", "knowledge", "decisions", "goals", "audit", "competitors", "metrics", "documents"],
  conversion: ["profile", "knowledge", "brand", "experiments", "goals", "audit", "metrics"],
  planner: ["profile", "knowledge", "decisions", "goals", "audit", "recommendations", "experiments", "marketing", "metrics", "tasks", "competitors"],
};

export function ContextTerminal() {
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { once: true, margin: "-20%" });
  const [workflow, setWorkflow] = useState("strategist");
  const scopes = WORKFLOWS[workflow];
  const code = [
    `$ growth-os run ${workflow}`,
    "",
    "> loading only what this job needs",
    ...scopes.map((s) => `  + ${s}`),
    "",
    `> ${SCOPES.length - scopes.length} other sources left out`,
    "> website text marked as untrusted",
    "> evidence labels required",
  ].join("\n");
  const { typed, done } = useTypewriter(code, inView, 12);

  return (
    <div ref={ref} className="grid gap-4 lg:grid-cols-[3fr_2fr]">
      <div className="overflow-hidden rounded-2xl border bg-[#070a08]">
        <div className="flex items-center gap-1.5 border-b px-4 py-2.5">
          <span className="size-2.5 rounded-full bg-[#ff7a59]" />
          <span className="size-2.5 rounded-full bg-[#ffc978]" />
          <span className="bg-primary size-2.5 rounded-full" />
          <span className="text-muted-foreground ml-2 font-mono text-[0.6875rem]">context-engine</span>
        </div>
        <div className="flex flex-wrap gap-1 border-b p-2">
          {Object.keys(WORKFLOWS).map((id) => (
            <button key={id} onClick={() => setWorkflow(id)} aria-pressed={workflow === id} className={cn("rounded-md px-2.5 py-1 font-mono text-xs transition-colors", workflow === id ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground")}>
              {id}
            </button>
          ))}
        </div>
        <pre className={cn("text-primary/90 h-[26rem] overflow-hidden p-4 font-mono text-[0.8125rem] leading-relaxed whitespace-pre-wrap", !done && "type-caret")}>{typed}</pre>
      </div>
      <div className="panel grid grid-cols-2 content-start gap-2 p-3">
        {SCOPES.map((scope, i) => {
          const on = scopes.includes(scope);
          return (
            <motion.div
              key={scope}
              animate={{ scale: on ? 1 : 0.96, opacity: on ? 1 : 0.4 }}
              transition={{ type: "spring", stiffness: 340, damping: 22, delay: on ? i * 0.03 : 0 }}
              className={cn("flex items-center gap-2 rounded-lg border p-2.5 font-mono text-[0.6875rem]", on ? "border-primary/50 bg-forest-soft text-forest-ink" : "text-muted-foreground")}
            >
              <span className={cn("size-1.5 shrink-0 rounded-full", on ? "bg-primary shadow-[0_0_8px_var(--primary)]" : "bg-input")} />
              <span className="truncate">{scope}</span>
            </motion.div>
          );
        })}
      </div>
    </div>
  );
}
