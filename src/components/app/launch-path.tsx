"use client";

import { AnimatePresence, motion } from "motion/react";
import { ArrowRight, Ban, Check, ChevronDown, Clock, Flag, RefreshCw, Rocket } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Sprout } from "@/components/sprout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { updateTask } from "@/lib/actions/work";
import { useWorkflow } from "@/lib/ai/client";
import { leafBurst } from "@/lib/confetti";
import { MODULES, type GeneratedAsset, type ModuleId } from "@/lib/domain";
import { cn } from "@/lib/utils";
import { ErrorNote, Field, PreviewBanner, WorkflowProgress, toastAction } from "./primitives";

type Step = {
  title: string;
  explanation: string;
  why_it_matters: string;
  exact_steps: string[];
  time_needed: string;
  done_when: string;
  related_module: string;
  terms: { term: string; meaning: string }[];
  task_id: string;
};
type Path = {
  title: string;
  reassurance: string;
  summary: string;
  phases: { name: string; goal: string; steps: Step[] }[];
  ignore_for_now: { thing: string; why: string }[];
  assumptions: string[];
};

const STATUSES = [
  { id: "idea", label: "I just have an idea" },
  { id: "building", label: "I'm still building it" },
  { id: "ready", label: "It's ready, but nobody knows about it" },
  { id: "launched", label: "It's live, but I have few or no customers" },
] as const;

export function LaunchPath({ asset, doneTasks }: { asset: GeneratedAsset | null; doneTasks: string[] }) {
  const path = asset?.content as unknown as Path | undefined;
  const [rebuilding, setRebuilding] = useState(false);
  if (!asset || !path || rebuilding) return <PathSetup onCancel={path ? () => setRebuilding(false) : undefined} />;
  return <PathView key={asset.id} asset={asset} path={path} initialDone={doneTasks} onRebuild={() => setRebuilding(true)} />;
}

function PathSetup({ onCancel }: { onCancel?: () => void }) {
  const router = useRouter();
  const run = useWorkflow("launch_path");
  const [status, setStatus] = useState<(typeof STATUSES)[number]["id"]>("building");
  const [hours, setHours] = useState("");
  const [budget, setBudget] = useState("");
  const [worry, setWorry] = useState("");

  const build = async () => {
    const result = await run.run({ status, hoursPerWeek: hours, budget, worry });
    if (result) {
      onCancel?.();
      router.refresh();
    }
  };

  if (run.status === "running") return <div className="mx-auto max-w-xl"><WorkflowProgress state={run} title="Working out where you should start" /></div>;

  return (
    <div className="mx-auto max-w-xl">
      <Sprout size={72} mood="happy" className="float-slow" />
      <h2 className="display mt-5 text-[2.25rem] md:text-[2.75rem]">Feeling lost? That&apos;s what this is for.</h2>
      <p className="text-muted-foreground mt-3 leading-relaxed">
        You don&apos;t need to know anything about marketing. Answer three quick questions, and you&apos;ll get a plain-English list of what to do, in order, including what to safely ignore.
      </p>
      {run.status === "error" && <div className="mt-4"><ErrorNote message={run.error!} code={run.errorCode} onRetry={build} /></div>}
      <div className="panel mt-6 space-y-4 p-5">
        <fieldset>
          <legend className="text-[0.8125rem] font-medium">Where are you right now?</legend>
          <div className="mt-2 space-y-1.5">
            {STATUSES.map((s) => (
              <button key={s.id} type="button" aria-pressed={status === s.id} onClick={() => setStatus(s.id)} className={cn("flex w-full items-center gap-2.5 rounded-xl border px-3 py-2.5 text-left text-sm transition-colors", status === s.id ? "border-primary bg-forest-soft" : "hover:border-input")}>
                <span className={cn("flex size-4 shrink-0 items-center justify-center rounded-full border", status === s.id ? "border-primary bg-primary text-primary-foreground" : "border-input")}>{status === s.id && <Check className="size-2.5" />}</span>
                {s.label}
              </button>
            ))}
          </div>
        </fieldset>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Hours a week you can spare" htmlFor="lp-hours"><Input id="lp-hours" value={hours} onChange={(e) => setHours(e.target.value)} placeholder="e.g. 5" /></Field>
          <Field label="Money you can spend" htmlFor="lp-budget"><Input id="lp-budget" value={budget} onChange={(e) => setBudget(e.target.value)} placeholder="$0 is fine" /></Field>
        </div>
        <Field label="What's worrying you most?" htmlFor="lp-worry" hint="Optional. Say it however it comes out.">
          <Textarea id="lp-worry" rows={2} value={worry} onChange={(e) => setWorry(e.target.value)} placeholder="e.g. I don't know what to post, or I hate being on camera" />
        </Field>
        <div className="flex items-center gap-2">
          <Button size="lg" className="flex-1" onClick={build}><Rocket /> Show me where to start</Button>
          {onCancel && <Button size="lg" variant="ghost" onClick={onCancel}>Cancel</Button>}
        </div>
      </div>
    </div>
  );
}

function PathView({ asset, path, initialDone, onRebuild }: { asset: GeneratedAsset; path: Path; initialDone: string[]; onRebuild: () => void }) {
  const router = useRouter();
  const [done, setDone] = useState(initialDone);
  const steps = path.phases.flatMap((p) => p.steps);
  const current = steps.find((s) => !done.includes(s.task_id));
  const pct = steps.length ? Math.round((done.filter((d) => steps.some((s) => s.task_id === d)).length / steps.length) * 100) : 0;
  const finished = steps.length > 0 && !current;

  const toggle = async (step: Step, x: number, y: number) => {
    const isDone = done.includes(step.task_id);
    setDone((list) => (isDone ? list.filter((d) => d !== step.task_id) : [...list, step.task_id]));
    if (!isDone) leafBurst(x, y, step === steps[steps.length - 1] ? 70 : 30);
    const { ok } = await toastAction(updateTask(step.task_id, { status: isDone ? "todo" : "done" }));
    if (!ok) setDone((list) => (isDone ? [...list, step.task_id] : list.filter((d) => d !== step.task_id)));
    else router.refresh();
  };

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_18rem]">
      <div className="min-w-0">
        <PreviewBanner show={asset.is_fallback} />
        <div className="panel relative overflow-hidden p-5">
          <div className="flex items-start gap-4">
            <Sprout size={64} mood={finished ? "happy" : "idle"} className="float-slow hidden sm:block" />
            <div className="min-w-0 flex-1">
              <h2 className="font-display text-xl font-semibold tracking-tight">{path.title}</h2>
              <p className="mt-1 text-sm leading-relaxed">{path.reassurance}</p>
              <p className="text-muted-foreground mt-1 text-[0.8125rem] leading-relaxed">{path.summary}</p>
            </div>
          </div>
          <div className="mt-4 flex items-center gap-3">
            <div className="bg-secondary h-2 flex-1 overflow-hidden rounded-full">
              <motion.div className="bg-primary h-full rounded-full shadow-[0_0_12px_var(--primary)]" animate={{ width: `${pct}%` }} transition={{ type: "spring", stiffness: 120, damping: 18 }} />
            </div>
            <span className="text-muted-foreground font-mono text-xs tabular-nums">{pct}%</span>
          </div>
          {finished && <p className="text-primary mt-3 text-sm font-medium">You did it. That&apos;s your first marketing, done. Ask the Strategist what comes next.</p>}
        </div>

        <div className="mt-6 space-y-7">
          {path.phases.map((phase) => (
            <section key={phase.name}>
              <h3 className="font-display text-lg font-semibold tracking-tight">{phase.name}</h3>
              <p className="text-muted-foreground text-[0.8125rem]">{phase.goal}</p>
              <ol className="relative mt-3 space-y-2">
                <span aria-hidden className="bg-border absolute top-4 bottom-4 left-[1.0625rem] w-0.5" />
                {phase.steps.map((step) => {
                  return <StepCard key={step.task_id} step={step} number={steps.indexOf(step) + 1} done={done.includes(step.task_id)} isCurrent={step === current} onToggle={toggle} />;
                })}
              </ol>
            </section>
          ))}
        </div>
        {path.assumptions.length > 0 && <p className="text-muted-foreground mt-6 text-xs">Assumes: {path.assumptions.join("; ")}</p>}
      </div>

      <aside className="space-y-4 lg:sticky lg:top-20 lg:self-start">
        <div className="panel p-4">
          <h3 className="flex items-center gap-2 text-sm font-medium"><Ban className="text-destructive size-4" /> Don&apos;t worry about these yet</h3>
          <p className="text-muted-foreground mt-1 text-xs">Everyone says you need them. You don&apos;t, for now.</p>
          <ul className="mt-3 space-y-2.5">
            {path.ignore_for_now.map((item) => (
              <li key={item.thing} className="text-[0.8125rem]">
                <span className="font-medium">{item.thing}</span>
                <span className="text-muted-foreground block text-xs leading-snug">{item.why}</span>
              </li>
            ))}
          </ul>
        </div>
        <Link href="/app/strategist?ask=I%27m%20stuck%20on%20my%20launch%20path.%20What%20should%20I%20do%3F" className="panel hover:border-primary block p-4 transition-colors">
          <p className="text-sm font-medium">Stuck on something?</p>
          <p className="text-muted-foreground mt-0.5 text-xs">Ask the Strategist, in your own words. There are no silly questions.</p>
        </Link>
        <Button variant="ghost" size="sm" className="w-full" onClick={onRebuild}><RefreshCw /> Make a new path</Button>
      </aside>
    </div>
  );
}

function StepCard({ step, number, done, isCurrent, onToggle }: { step: Step; number: number; done: boolean; isCurrent: boolean; onToggle: (step: Step, x: number, y: number) => void }) {
  const [open, setOpen] = useState(isCurrent);
  const related = MODULES[step.related_module as ModuleId];
  return (
    <li className={cn("panel relative overflow-hidden transition-colors", isCurrent && "border-primary/60 shadow-[0_0_40px_-16px_rgb(184,242,78,0.6)]")}>
      <div className="flex items-start gap-3 p-3">
        <button
          onClick={(e) => onToggle(step, e.clientX, e.clientY)}
          aria-label={done ? `Mark step ${number} as not done` : `Mark step ${number} as done`}
          aria-pressed={done}
          className={cn("relative z-10 flex size-[1.625rem] shrink-0 items-center justify-center rounded-full border-2 font-mono text-xs transition-colors", done ? "bg-primary border-primary text-primary-foreground" : isCurrent ? "border-primary bg-card text-primary" : "border-input bg-card text-muted-foreground hover:border-primary")}
        >
          <AnimatePresence mode="wait" initial={false}>
            <motion.span key={done ? "y" : "n"} initial={{ scale: 0 }} animate={{ scale: 1 }} exit={{ scale: 0 }} transition={{ type: "spring", stiffness: 600, damping: 26 }}>
              {done ? <Check className="size-3.5" /> : number}
            </motion.span>
          </AnimatePresence>
        </button>
        <button onClick={() => setOpen((o) => !o)} aria-expanded={open} className="flex min-w-0 flex-1 items-start gap-3 text-left">
          <span className="min-w-0 flex-1">
            <span className={cn("block text-sm leading-snug font-medium", done && "text-muted-foreground line-through")}>{step.title}</span>
            {isCurrent && <span className="eyebrow mt-1 text-[0.625rem]">Start here</span>}
          </span>
          <span className="text-muted-foreground mt-0.5 hidden shrink-0 items-center gap-1 text-xs sm:flex"><Clock className="size-3" /> {step.time_needed}</span>
          <motion.span animate={{ rotate: open ? 180 : 0 }} className="text-muted-foreground"><ChevronDown className="size-4" /></motion.span>
        </button>
      </div>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
            <div className="space-y-3 border-t px-4 py-3 pl-12 text-[0.8125rem] leading-relaxed">
              <p>{step.explanation}</p>
              <p className="text-muted-foreground"><span className="text-foreground font-medium">Why bother: </span>{step.why_it_matters}</p>
              <div>
                <p className="font-medium">Exactly what to do</p>
                <ol className="mt-1.5 space-y-1.5">
                  {step.exact_steps.map((s, i) => (
                    <li key={i} className="flex gap-2"><span className="text-primary shrink-0 font-mono text-xs leading-5">{i + 1}.</span><span>{s}</span></li>
                  ))}
                </ol>
              </div>
              <p className="bg-forest-soft text-forest-ink flex items-start gap-2 rounded-lg px-3 py-2 text-xs"><Flag className="mt-0.5 size-3 shrink-0" /><span><strong className="font-medium">You&apos;re done when: </strong>{step.done_when}</span></p>
              {step.terms.length > 0 && (
                <dl className="text-muted-foreground space-y-1 text-xs">
                  {step.terms.map((t) => (<div key={t.term}><dt className="text-foreground inline font-medium">{t.term}: </dt><dd className="inline">{t.meaning}</dd></div>))}
                </dl>
              )}
              <div className="flex flex-wrap items-center gap-2">
                <Button size="sm" variant={done ? "outline" : "default"} onClick={(e) => onToggle(step, e.clientX, e.clientY)}>
                  <Check /> {done ? "Mark as not done" : "I did this"}
                </Button>
                {related && step.related_module !== "launch" && step.related_module !== "general" && (
                  <Link href={related.href} className="text-primary inline-flex items-center gap-1 text-xs font-medium">Open {related.label} <ArrowRight className="size-3" /></Link>
                )}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </li>
  );
}
