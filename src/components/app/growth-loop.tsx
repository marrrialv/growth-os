"use client";

import { motion } from "motion/react";
import { Check } from "lucide-react";
import Link from "next/link";
import { cn } from "@/lib/utils";

export type LoopStage = { id: string; label: string; detail: string; href: string; done: boolean };

/** The workspace's progress through the growth loop, drawn from real saved work. */
export function GrowthLoop({ stages }: { stages: LoopStage[] }) {
  const nextIndex = stages.findIndex((s) => !s.done);
  return (
    <ol className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border bg-border sm:grid-cols-3 lg:grid-cols-6">
      {stages.map((stage, i) => {
        const isNext = i === nextIndex;
        return (
          <motion.li key={stage.id} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05 }} className="bg-card">
            <Link href={stage.href} className={cn("hover:bg-muted/50 flex h-full flex-col p-3.5 transition-colors", isNext && "bg-forest-soft/50")}>
              <span className="flex items-center gap-1.5">
                <span
                  className={cn(
                    "flex size-4 items-center justify-center rounded-full border text-[0.5625rem]",
                    stage.done ? "bg-primary border-primary text-primary-foreground" : isNext ? "border-primary" : "",
                  )}
                >
                  {stage.done ? <Check className="size-2.5" /> : isNext ? <span className="live-dot size-1.5" /> : null}
                </span>
                <span className="text-[0.8125rem] font-medium">{stage.label}</span>
              </span>
              <span className="text-muted-foreground mt-1.5 text-xs leading-snug">{stage.detail}</span>
            </Link>
          </motion.li>
        );
      })}
    </ol>
  );
}
