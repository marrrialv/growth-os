"use client";

import { AnimatePresence, motion } from "motion/react";
import { ArrowRight, Check, ChevronDown, CircleCheck, CircleDashed, CircleX, ListPlus, MoreHorizontal, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { convertRecommendationTo, createExperiment } from "@/lib/actions/platform";
import { leafBurst } from "@/lib/confetti";
import { convertRecommendation, dismissRecommendation } from "@/lib/actions/work";
import type { RecommendationT } from "@/lib/ai/schemas";
import type { ViewBlock } from "@/lib/ai/views";
import { MODULES, type ModuleId } from "@/lib/domain";
import { cn } from "@/lib/utils";
import { CopyButton, EvidenceBadge, PriorityBadge } from "./primitives";

type Dict = Record<string, unknown>;

function BlockTitle({ children }: { children: React.ReactNode }) {
  return <h3 className="section-label mb-2.5">{children}</h3>;
}

export function StructuredView({
  blocks,
  output,
  recStatuses,
}: {
  blocks: ViewBlock[];
  output: Dict;
  /** Latest status per recommendation id, from the database. */
  recStatuses?: Record<string, { status: string; task_id: string | null }>;
}) {
  return (
    <div className="space-y-7">
      {blocks.map((block) => {
        const value = output[block.key];
        if (value == null || value === "" || (Array.isArray(value) && value.length === 0)) return null;
        const title = "title" in block ? block.title : undefined;
        return (
          <section key={block.key}>
            {title && <BlockTitle>{title}</BlockTitle>}
            <Block block={block} value={value} recStatuses={recStatuses} />
          </section>
        );
      })}
    </div>
  );
}

function Block({ block, value, recStatuses }: { block: ViewBlock; value: unknown; recStatuses?: Record<string, { status: string; task_id: string | null }> }) {
  switch (block.kind) {
    case "prose":
      return <p className="prose-output">{String(value)}</p>;
    case "findings":
      return (
        <ul className="panel divide-y">
          {(value as Dict[]).map((f, i) => (
            <li key={i} className="flex items-start gap-3 px-4 py-3 text-[0.8125rem] leading-relaxed">
              <span className="w-[5rem] shrink-0 pt-px"><EvidenceBadge level={String(f.evidence)} /></span>
              <span className="min-w-0">
                {String(f.statement)}
                {f.source ? <span className="text-muted-foreground block text-xs break-all">{String(f.source)}</span> : null}
              </span>
            </li>
          ))}
        </ul>
      );
    case "list":
      return (
        <ul className="panel divide-y">
          {(value as string[]).map((item, i) => (
            <li key={i} className="group flex items-start justify-between gap-3 px-4 py-2.5 text-[0.8125rem] leading-relaxed">
              <span>{item}</span>
              {block.copy && <CopyButton text={item} label="" className="opacity-0 transition-opacity group-hover:opacity-100 focus:opacity-100" />}
            </li>
          ))}
        </ul>
      );
    case "fields":
      return (
        <dl className="panel divide-y">
          {block.fields.map(([label, key]) => (
            <div key={key} className="grid gap-1 px-4 py-3 sm:grid-cols-[10rem_1fr] sm:gap-3">
              <dt className="text-muted-foreground text-[0.8125rem]">{label}</dt>
              <dd className="text-[0.8125rem] leading-relaxed">{String((value as Dict)[key] || "Not determined")}</dd>
            </div>
          ))}
        </dl>
      );
    case "kv":
      return (
        <dl className="panel divide-y">
          {(value as Dict[]).map((row, i) => (
            <div key={i} className="group grid gap-1 px-4 py-3 sm:grid-cols-[10rem_1fr_auto] sm:gap-3">
              <dt className="text-muted-foreground text-[0.8125rem]">{String(row[block.labelKey])}</dt>
              <dd className="min-w-0 text-[0.8125rem] leading-relaxed break-words">{String(row[block.valueKey])}</dd>
              {block.copy && <CopyButton text={String(row[block.valueKey])} label="" />}
            </div>
          ))}
        </dl>
      );
    case "checks":
      return (
        <ul className="panel grid divide-y sm:grid-cols-2 sm:divide-y-0">
          {(value as Dict[]).map((check, i) => (
            <li key={i} className="flex items-start gap-2.5 border-b px-4 py-3 text-[0.8125rem] last:border-0">
              {check.status === "pass" ? (
                <CircleCheck className="text-primary mt-0.5 size-3.5 shrink-0" aria-label="Pass" />
              ) : check.status === "issue" ? (
                <CircleX className="text-destructive mt-0.5 size-3.5 shrink-0" aria-label="Issue" />
              ) : (
                <CircleDashed className="text-muted-foreground mt-0.5 size-3.5 shrink-0" aria-label="Unknown" />
              )}
              <span>
                <span className="font-medium">{String(check.check)}</span>
                <span className="text-muted-foreground block text-xs">{String(check.detail)}</span>
              </span>
            </li>
          ))}
        </ul>
      );
    case "cards":
      return (
        <div className="grid gap-3 lg:grid-cols-2">
          {(value as Dict[]).map((row, i) => (
            <article key={i} className="panel min-w-0 p-4">
              <div className="flex items-start justify-between gap-3">
                <h4 className="text-sm leading-snug font-medium">{String(row[block.heading])}</h4>
                {block.copyField && row[block.copyField] ? <CopyButton text={String(row[block.copyField])} label="" /> : null}
              </div>
              {block.meta && row[block.meta] ? (
                block.meta === "evidence" ? (
                  <div className="mt-1.5"><EvidenceBadge level={String(row[block.meta])} /></div>
                ) : (
                  <p className="text-muted-foreground mt-0.5 text-xs">{String(row[block.meta])}</p>
                )
              ) : null}
              <dl className="mt-3 space-y-2.5">
                {block.fields.filter(([, key]) => row[key] && (row[key] as unknown[]).length !== 0).map(([label, key]) => (
                  <div key={key}>
                    <dt className="text-muted-foreground text-xs">{label}</dt>
                    <dd className="prose-output mt-0.5 text-[0.8125rem]">
                      {Array.isArray(row[key]) ? (row[key] as string[]).map((item) => `• ${item}`).join("\n") : String(row[key])}
                    </dd>
                  </div>
                ))}
              </dl>
              {block.trackAsExperiment && <TrackExperiment test={row} />}
            </article>
          ))}
        </div>
      );
    case "recommendations":
      return (
        <div className="space-y-2.5">
          {(value as RecommendationT[]).map((rec, i) => (
            <RecommendationCard key={rec.id ?? i} rec={rec} status={rec.id ? recStatuses?.[rec.id] : undefined} defaultOpen={i === 0} />
          ))}
        </div>
      );
  }
}

/** Saves an A/B idea to the experiment library. It starts as an idea: results only exist once measured. */
function TrackExperiment({ test }: { test: Dict }) {
  const [saved, setSaved] = useState(false);
  const [pending, start] = useTransition();
  if (saved) return <Link href="/app/experiments" className="text-primary mt-3 inline-flex items-center gap-1.5 text-xs font-medium"><Check className="size-3.5" /> In Experiments</Link>;
  return (
    <Button
      size="sm"
      variant="outline"
      className="mt-3"
      disabled={pending}
      onClick={() =>
        start(async () => {
          const hypothesis = String(test.hypothesis ?? "");
          const result = await createExperiment({ title: hypothesis.slice(0, 120) || "A/B test", hypothesis, proposed_change: `Control: ${test.control}\nVariant: ${test.variant}`, measurement: String(test.metric ?? ""), source_module: "conversion" });
          if (result.ok) setSaved(true);
          else toast.error(result.error);
        })
      }
    >
      <ListPlus /> Track as experiment
    </Button>
  );
}

export function RecommendationCard({
  rec,
  status,
  defaultOpen = false,
}: {
  rec: RecommendationT;
  status?: { status: string; task_id: string | null };
  defaultOpen?: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const [state, setState] = useState(status?.status ?? "open");
  const [pending, start] = useTransition();
  const router = useRouter();
  const related = MODULES[rec.related_module as ModuleId];
  const [movedTo, setMovedTo] = useState<{ label: string; href: string } | null>(status?.status === "converted" && !status.task_id ? { label: "Moved into your work", href: "/app/tasks" } : null);

  const convert = (target: "project" | "experiment" | "campaign" | "goal", label: string) =>
    start(async () => {
      if (!rec.id) return;
      const result = await convertRecommendationTo(rec.id, target);
      if (result.ok) {
        setState("converted");
        setMovedTo({ label, href: result.data.href });
        toast.success(label, { action: { label: "View", onClick: () => router.push(result.data.href) } });
      } else toast.error(result.error);
    });

  const addTask = (event: React.MouseEvent) => {
    const { clientX, clientY } = event;
    start(async () => {
      if (!rec.id) return;
      const result = await convertRecommendation(rec.id);
      if (result.ok) {
        setState("converted");
        leafBurst(clientX, clientY);
        toast.success("Added to Projects & Tasks", {
          action: { label: "View", onClick: () => router.push("/app/tasks") },
        });
      } else toast.error(result.error);
    });
  };

  return (
    <motion.article layout="position" className={cn("panel overflow-hidden transition-opacity", state === "dismissed" && "opacity-55")}>
      <button onClick={() => setOpen((o) => !o)} aria-expanded={open} className="hover:bg-muted/40 flex w-full items-start gap-3 p-4 text-left transition-colors">
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-center gap-2">
            <span className="text-sm leading-snug font-medium">{rec.title}</span>
            <PriorityBadge priority={rec.priority} />
          </span>
          {!open && <span className="text-muted-foreground mt-1 line-clamp-1 block text-[0.8125rem]">{rec.what}</span>}
        </span>
        <motion.span animate={{ rotate: open ? 180 : 0 }} className="text-muted-foreground mt-0.5"><ChevronDown className="size-4" /></motion.span>
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
            <div className="space-y-3.5 border-t px-4 py-4 text-[0.8125rem] leading-relaxed">
              <Row label="What to do">{rec.what}</Row>
              <Row label="Why it matters">{rec.why}</Row>
              <Row label="Expected benefit">{rec.expected_benefit}</Row>
              {rec.steps?.length > 0 && (
                <Row label="Steps">
                  <ol className="list-inside list-decimal space-y-1">
                    {rec.steps.map((s, i) => (<li key={i}>{s}</li>))}
                  </ol>
                </Row>
              )}
              {rec.assumptions?.length > 0 && <Row label="Assumes">{rec.assumptions.join("; ")}</Row>}
              <Row label="How to measure">{rec.success_measure}</Row>
            </div>
            <div className="flex flex-wrap items-center gap-2 border-t px-4 py-2.5">
              {rec.id && state === "open" && (
                <>
                  <Button size="sm" onClick={addTask} disabled={pending}>
                    <ListPlus /> {pending ? "Adding…" : "Add to tasks"}
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => {
                      setState("dismissed");
                      if (rec.id) void dismissRecommendation(rec.id);
                    }}
                  >
                    <X /> Dismiss
                  </Button>
                  <DropdownMenu>
                    <DropdownMenuTrigger disabled={pending} className="text-muted-foreground hover:text-foreground hover:bg-muted inline-flex h-8 items-center gap-1 rounded-lg px-2 text-xs transition-colors outline-none"><MoreHorizontal className="size-3.5" /> Turn into</DropdownMenuTrigger>
                    <DropdownMenuContent align="start" className="w-48">
                      <DropdownMenuItem onClick={() => convert("project", "Created a project with its steps as tasks")}>A project with tasks</DropdownMenuItem>
                      <DropdownMenuItem onClick={() => convert("experiment", "Added to Experiments")}>An experiment</DropdownMenuItem>
                      <DropdownMenuItem onClick={() => convert("campaign", "Created a campaign")}>A campaign</DropdownMenuItem>
                      <DropdownMenuItem onClick={() => convert("goal", "Added as a goal")}>A goal</DropdownMenuItem>
                      {rec.id && <DropdownMenuItem onClick={() => router.push(`/app/creative/new?rec=${rec.id}`)}>A social carousel</DropdownMenuItem>}
                    </DropdownMenuContent>
                  </DropdownMenu>
                </>
              )}
              {state === "converted" && (
                <Link href={movedTo?.href ?? "/app/tasks"} className="text-primary inline-flex items-center gap-1.5 text-xs font-medium">
                  <Check className="size-3.5" /> {movedTo?.label ?? "In your tasks"}
                </Link>
              )}
              {state === "dismissed" && <span className="text-muted-foreground text-xs">Dismissed</span>}
              {related && rec.related_module !== "general" && (
                <Link href={related.href} className="text-muted-foreground hover:text-foreground ml-auto inline-flex items-center gap-1 text-xs transition-colors">
                  Open {related.label} <ArrowRight className="size-3" />
                </Link>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.article>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid gap-0.5 sm:grid-cols-[8.5rem_1fr] sm:gap-3">
      <span className="text-muted-foreground">{label}</span>
      <div className="min-w-0">{children}</div>
    </div>
  );
}
