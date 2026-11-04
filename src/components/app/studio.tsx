"use client";

import { AnimatePresence, motion } from "motion/react";
import { Download, Printer, Sparkles, Trash2, Wand2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { deleteAsset } from "@/lib/actions/library";
import type { StudioMode } from "@/lib/ai/catalog";
import { useWorkflow } from "@/lib/ai/client";
import { VIEWS, downloadText, toMarkdown } from "@/lib/ai/views";
import type { GeneratedAsset } from "@/lib/domain";
import { cn } from "@/lib/utils";
import { TimeAgo, ConfirmDialog, CopyButton, EmptyState, ErrorNote, Field, PreviewBanner, WorkflowProgress, toastAction } from "./primitives";
import { StructuredView } from "./structured-view";

export type RecStatuses = Record<string, { status: string; task_id: string | null }>;

/** The shared workspace for Pricing, Retention and Conversion: choose a job, give details, get structured output, keep it. */
export function Studio({
  workflow,
  module,
  modes,
  history,
  selected,
  recStatuses,
  detailsLabel,
  detailsPlaceholder,
  urlLabel,
  defaultUrl,
  canExport,
}: {
  workflow: string;
  module: string;
  modes: StudioMode[];
  history: GeneratedAsset[];
  selected: GeneratedAsset | null;
  recStatuses: RecStatuses;
  detailsLabel: string;
  detailsPlaceholder: string;
  urlLabel: string;
  defaultUrl: string;
  canExport: boolean;
}) {
  const router = useRouter();
  const run = useWorkflow(workflow);
  const initialInputs = (selected?.inputs ?? {}) as { mode?: string; details?: string; url?: string };
  const [mode, setMode] = useState(initialInputs.mode ?? modes[0].id);
  const [details, setDetails] = useState(initialInputs.details ?? "");
  const [url, setUrl] = useState(initialInputs.url ?? defaultUrl);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const generate = async () => {
    const result = await run.run({ mode, details, url });
    if (result?.href) {
      router.push(result.href);
      router.refresh();
    }
  };

  const running = run.status === "running";
  const output = selected?.content;

  return (
    <div className="grid gap-6 lg:grid-cols-[20rem_minmax(0,1fr)]">
      <div className="space-y-5 lg:sticky lg:top-20 lg:self-start">
        <div className="panel p-4">
          <p className="section-label">What do you need?</p>
          <div className="mt-2.5 space-y-0.5" role="radiogroup" aria-label="Task">
            {modes.map((m) => (
              <button
                key={m.id}
                role="radio"
                aria-checked={mode === m.id}
                onClick={() => setMode(m.id)}
                className={cn("relative block w-full rounded-lg px-2.5 py-1.5 text-left transition-colors", mode !== m.id && "hover:bg-muted/70")}
              >
                {mode === m.id && <motion.span layoutId={`${module}-mode`} className="bg-forest-soft absolute inset-0 rounded-lg" />}
                <span className="relative block text-[0.8125rem] font-medium">{m.label}</span>
                <span className="text-muted-foreground relative block text-xs">{m.hint}</span>
              </button>
            ))}
          </div>
          <div className="mt-4 space-y-3 border-t pt-4">
            <Field label={urlLabel} htmlFor={`${module}-url`} hint="Optional. Public pages only.">
              <Input id={`${module}-url`} value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://" />
            </Field>
            <Field label={detailsLabel} htmlFor={`${module}-details`}>
              <Textarea id={`${module}-details`} rows={5} value={details} onChange={(e) => setDetails(e.target.value)} placeholder={detailsPlaceholder} />
            </Field>
            <Button className="w-full" onClick={generate} disabled={running}>
              <Wand2 /> {running ? "Working…" : "Generate"}
            </Button>
            <p className="text-muted-foreground text-xs leading-snug">Your saved business context is included automatically.</p>
          </div>
        </div>

        {history.length > 0 && (
          <div className="panel p-2">
            <p className="section-label px-2 pt-1.5 pb-1">Saved</p>
            <ul>
              {history.map((asset) => (
                <li key={asset.id}>
                  <Link
                    href={`/app/${module}?asset=${asset.id}`}
                    className={cn("block rounded-lg px-2 py-1.5 transition-colors", selected?.id === asset.id ? "bg-secondary" : "hover:bg-muted/70")}
                  >
                    <span className="block truncate text-[0.8125rem]">{asset.title}</span>
                    <span className="text-muted-foreground block text-[0.6875rem]"><TimeAgo date={asset.created_at} /></span>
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
            <WorkflowProgress key="progress" state={run} />
          ) : (
            <motion.div key={selected?.id ?? "empty"} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
              {run.status === "error" && <div className="mb-4"><ErrorNote message={run.error!} code={run.errorCode} onRetry={generate} /></div>}
              {selected && output ? (
                <>
                  <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h2 className="text-lg font-medium tracking-tight">{selected.title}</h2>
                      <p className="text-muted-foreground text-xs"><TimeAgo date={selected.created_at} /></p>
                    </div>
                    <div className="flex items-center gap-1.5" data-no-print>
                      <CopyButton text={toMarkdown(selected.title, VIEWS[workflow], output)} label="Copy all" className="mr-2" />
                      {canExport && (
                        <>
                          <Button size="sm" variant="outline" onClick={() => downloadText(`${selected.title}.md`, toMarkdown(selected.title, VIEWS[workflow], output))}>
                            <Download /> Export
                          </Button>
                          <Button size="sm" variant="ghost" onClick={() => window.print()} aria-label="Print">
                            <Printer />
                          </Button>
                        </>
                      )}
                      <Button size="sm" variant="ghost" onClick={() => setConfirmDelete(true)} aria-label="Delete">
                        <Trash2 />
                      </Button>
                    </div>
                  </div>
                  <PreviewBanner show={selected.is_fallback} />
                  <StructuredView blocks={VIEWS[workflow]} output={output} recStatuses={recStatuses} />
                  <ConfirmDialog
                    open={confirmDelete}
                    onOpenChange={setConfirmDelete}
                    title="Delete this output?"
                    body="It will be removed from your library. Tasks already created from it stay in place."
                    onConfirm={async () => {
                      const { ok } = await toastAction(deleteAsset(selected.id));
                      if (ok) router.push(`/app/${module}`);
                    }}
                  />
                </>
              ) : (
                run.status !== "error" && (
                  <EmptyState icon={Sparkles} title="Nothing generated yet" body="Pick what you need on the left, add any details you have, and generate. Everything is saved here." className="min-h-80 justify-center" />
                )
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
