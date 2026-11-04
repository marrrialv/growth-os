"use client";

import { AnimatePresence, motion } from "motion/react";
import { ArrowRight, Check, Compass, Lock, Trash2, Wand2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { deletePlan, updatePlanStatus } from "@/lib/actions/work";
import { useWorkflow } from "@/lib/ai/client";
import type { GrowthPlan, Task } from "@/lib/domain";
import { MODULES, type ModuleId } from "@/lib/domain";
import { cn, formatDate } from "@/lib/utils";
import { TimeAgo, ConfirmDialog, EmptyState, ErrorNote, Field, PreviewBanner, PriorityBadge, WorkflowProgress, toastAction } from "./primitives";

const HORIZONS = [
  { days: 7 as const, label: "7 days", hint: "A focused sprint" },
  { days: 30 as const, label: "30 days", hint: "A meaningful project" },
  { days: 90 as const, label: "90 days", hint: "A full quarter" },
];

type PlanContent = { themes?: string[]; based_on?: string[]; assumptions?: string[]; success_metrics?: string[] };

export function PlannerClient({
  plans,
  selected,
  tasks,
  allowed,
  usedSources,
}: {
  plans: GrowthPlan[];
  selected: GrowthPlan | null;
  tasks: Task[];
  allowed: Record<7 | 30 | 90, boolean>;
  usedSources: string[];
}) {
  const router = useRouter();
  const run = useWorkflow("growth_plan");
  const [horizon, setHorizon] = useState<7 | 30 | 90>(7);
  const [hours, setHours] = useState("");
  const [budget, setBudget] = useState("");
  const [focus, setFocus] = useState("");
  const [confirm, setConfirm] = useState(false);

  const generate = async () => {
    const result = await run.run({ horizon, hoursPerWeek: hours, budget, focus });
    if (result?.href) {
      router.push(result.href);
      router.refresh();
    }
  };

  const running = run.status === "running";
  const content = (selected?.content ?? {}) as PlanContent;
  const done = tasks.filter((t) => t.status === "done").length;
  const pct = tasks.length ? Math.round((done / tasks.length) * 100) : 0;

  return (
    <div className="grid gap-6 lg:grid-cols-[20rem_minmax(0,1fr)]">
      <div className="space-y-5 lg:sticky lg:top-20 lg:self-start">
        <div className="panel space-y-3.5 p-4">
          <div>
            <p className="text-[0.8125rem] font-medium">Time horizon</p>
            <div className="mt-2 grid grid-cols-3 gap-1.5">
              {HORIZONS.map((h) => (
                <button
                  key={h.days}
                  onClick={() => allowed[h.days] && setHorizon(h.days)}
                  disabled={!allowed[h.days]}
                  aria-pressed={horizon === h.days}
                  title={allowed[h.days] ? h.hint : "Upgrade to use this horizon"}
                  className={cn(
                    "relative rounded-lg border px-2 py-2 text-center text-[0.8125rem] transition-colors disabled:cursor-not-allowed disabled:opacity-55",
                    horizon === h.days ? "border-primary bg-forest-soft font-medium" : "bg-card hover:border-input",
                  )}
                >
                  {h.label}
                  {!allowed[h.days] && <Lock className="absolute top-1 right-1 size-2.5" aria-label="Locked" />}
                </button>
              ))}
            </div>
            {(!allowed[30] || !allowed[90]) && (
              <Link href="/app/settings?tab=subscription" className="text-muted-foreground hover:text-foreground mt-1.5 block text-xs underline-offset-2 hover:underline">Longer plans are on higher tiers</Link>
            )}
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <Field label="Hours a week" htmlFor="plan-hours"><Input id="plan-hours" value={hours} onChange={(e) => setHours(e.target.value)} placeholder="e.g. 10" /></Field>
            <Field label="Budget" htmlFor="plan-budget"><Input id="plan-budget" value={budget} onChange={(e) => setBudget(e.target.value)} placeholder="e.g. $500" /></Field>
          </div>
          <Field label="Anything to focus on?" htmlFor="plan-focus">
            <Textarea id="plan-focus" rows={3} value={focus} onChange={(e) => setFocus(e.target.value)} placeholder="e.g. Launching on Product Hunt in May" />
          </Field>
          {usedSources.length > 0 && (
            <div>
              <p className="text-muted-foreground text-xs">Will draw on:</p>
              <div className="mt-1 flex flex-wrap gap-1">
                {usedSources.map((s) => (<span key={s} className="bg-muted rounded-md px-1.5 py-0.5 text-[0.6875rem]">{s}</span>))}
              </div>
            </div>
          )}
          <Button className="w-full" onClick={generate} disabled={running}><Wand2 /> {running ? "Planning…" : "Generate plan"}</Button>
        </div>

        {plans.length > 0 && (
          <div className="panel p-2">
            <p className="section-label px-2 pt-1.5 pb-1">Plans</p>
            <ul>
              {plans.map((p) => (
                <li key={p.id}>
                  <Link href={`/app/planner?plan=${p.id}`} className={cn("block rounded-lg px-2 py-1.5 transition-colors", selected?.id === p.id ? "bg-secondary" : "hover:bg-muted/70")}>
                    <span className="block truncate text-[0.8125rem]">{p.title}</span>
                    <span className="text-muted-foreground block text-[0.6875rem]">{p.horizon} days · {p.status} · <TimeAgo date={p.created_at} /></span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>

      <div className="min-w-0">
        <AnimatePresence mode="wait">
          {running ? (
            <WorkflowProgress key="p" state={run} title={`Building your ${horizon}-day plan`} />
          ) : (
            <motion.div key={selected?.id ?? "empty"} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
              {run.status === "error" && <div className="mb-4"><ErrorNote message={run.error!} code={run.errorCode} onRetry={generate} /></div>}
              {selected ? (
                <>
                  <PreviewBanner show={selected.is_fallback} />
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0 max-w-2xl">
                      <h2 className="text-lg font-medium tracking-tight">{selected.title}</h2>
                      <p className="text-muted-foreground mt-1 text-sm leading-relaxed">{selected.summary}</p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      {selected.status === "active" ? (
                        <Button size="sm" variant="outline" onClick={async () => { const { ok } = await toastAction(updatePlanStatus(selected.id, "completed"), "Plan completed"); if (ok) router.refresh(); }}><Check /> Mark complete</Button>
                      ) : (
                        <Button size="sm" variant="outline" onClick={async () => { const { ok } = await toastAction(updatePlanStatus(selected.id, "active")); if (ok) router.refresh(); }}>Reactivate</Button>
                      )}
                      <Button size="sm" variant="ghost" onClick={() => setConfirm(true)} aria-label="Delete plan"><Trash2 /></Button>
                    </div>
                  </div>

                  <div className="panel mt-5 flex items-center gap-4 p-4">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-baseline justify-between gap-3 text-[0.8125rem]">
                        <span className="font-medium">Progress</span>
                        <span className="text-muted-foreground text-xs tabular-nums">{done} of {tasks.length} tasks done</span>
                      </div>
                      <div className="bg-secondary mt-2 h-1.5 overflow-hidden rounded-full">
                        <motion.div className="bg-primary h-full rounded-full" initial={{ width: 0 }} animate={{ width: `${pct}%` }} />
                      </div>
                    </div>
                    {selected.project_id && (
                      <Link href={`/app/tasks?project=${selected.project_id}`} className={cn(buttonVariants({ variant: "outline", size: "sm" }))}>Open board <ArrowRight /></Link>
                    )}
                  </div>

                  {content.themes?.length ? (
                    <div className="mt-5 flex flex-wrap gap-1.5">
                      {content.themes.map((t) => (<span key={t} className="bg-forest-soft text-forest-ink rounded-md px-2 py-1 text-xs">{t}</span>))}
                    </div>
                  ) : null}

                  <section className="mt-6">
                    <h3 className="section-label mb-2.5">Tasks</h3>
                    <ul className="panel divide-y">
                      {tasks.map((task, i) => (
                        <motion.li key={task.id} initial={{ opacity: 0, x: -6 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: Math.min(i * 0.03, 0.4) }} className="px-4 py-3">
                          <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1">
                            <p className={cn("min-w-0 flex-1 text-[0.8125rem] font-medium", task.status === "done" && "text-muted-foreground line-through")}>{task.title}</p>
                            <div className="flex items-center gap-2">
                              <PriorityBadge priority={task.priority} />
                              <span className="text-muted-foreground text-xs tabular-nums">{formatDate(task.due_date, { month: "short", day: "numeric" })}</span>
                            </div>
                          </div>
                          {task.description && <p className="text-muted-foreground mt-1 text-xs leading-relaxed">{task.description}</p>}
                          <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs">
                            {task.expected_outcome && <span><span className="text-muted-foreground">Outcome:</span> {task.expected_outcome}</span>}
                            {MODULES[task.related_module as ModuleId] && task.related_module !== "general" && (
                              <Link href={MODULES[task.related_module as ModuleId].href} className="text-primary underline-offset-2 hover:underline">{MODULES[task.related_module as ModuleId].label}</Link>
                            )}
                          </div>
                        </motion.li>
                      ))}
                    </ul>
                  </section>

                  <div className="mt-6 grid gap-4 sm:grid-cols-2">
                    {([["Success measures", content.success_metrics], ["Assumptions", content.assumptions], ["Based on", content.based_on]] as const).map(([title, items]) =>
                      items?.length ? (
                        <div key={title}>
                          <h3 className="section-label mb-1.5">{title}</h3>
                          <ul className="text-muted-foreground space-y-1 text-[0.8125rem] leading-relaxed">
                            {items.map((x) => (<li key={x}>{x}</li>))}
                          </ul>
                        </div>
                      ) : null,
                    )}
                  </div>

                  <ConfirmDialog
                    open={confirm}
                    onOpenChange={setConfirm}
                    title="Delete this plan and its tasks?"
                    body={`The plan and its ${tasks.length} tasks will be permanently removed.`}
                    onConfirm={async () => {
                      const { ok } = await toastAction(deletePlan(selected.id, true), "Plan deleted");
                      if (ok) {
                        router.push("/app/planner");
                        router.refresh();
                      }
                    }}
                  />
                </>
              ) : (
                run.status !== "error" && (
                  <EmptyState icon={Compass} title="Create your first plan" body="Choose a horizon and tell us your time and budget. The plan becomes a project full of dated tasks you can start on right away." className="min-h-80 justify-center" />
                )
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
