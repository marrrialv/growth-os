"use client";

import { AnimatePresence, motion } from "motion/react";
import { ArrowRight, Download, ExternalLink, Globe, MessagesSquare, Printer, Trash2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { deleteAudit } from "@/lib/actions/library";
import { useWorkflow } from "@/lib/ai/client";
import { VIEWS, downloadText, toMarkdown } from "@/lib/ai/views";
import type { Audit } from "@/lib/domain";
import { cn, formatDate, hostnameOf } from "@/lib/utils";
import { TimeAgo, ConfirmDialog, ContextChips, CopyButton, EmptyState, ErrorNote, PreviewBanner, WorkflowProgress, toastAction } from "./primitives";
import { ShareButton } from "./share-button";
import { StructuredView } from "./structured-view";
import type { RecStatuses } from "./studio";

export function IntelligenceClient({
  audits,
  selected,
  recStatuses,
  defaultUrl,
  autoRunUrl,
  canExport,
}: {
  audits: Audit[];
  selected: Audit | null;
  recStatuses: RecStatuses;
  defaultUrl: string;
  autoRunUrl: string | null;
  canExport: boolean;
}) {
  const router = useRouter();
  const run = useWorkflow("website_audit");
  const [url, setUrl] = useState(autoRunUrl ?? defaultUrl);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const autoStarted = useRef(false);

  const start = async (target = url) => {
    const result = await run.run({ url: target });
    if (result?.href) {
      router.push(result.href);
      router.refresh();
    }
  };

  useEffect(() => {
    // Coming from onboarding's "Audit my website" button starts the audit straight away.
    if (autoRunUrl && !autoStarted.current) {
      autoStarted.current = true;
      void start(autoRunUrl);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoRunUrl]);

  const running = run.status === "running";
  const report = selected?.report as Record<string, unknown> | null | undefined;
  const pages = selected ? (selected.page_data as { home?: { url: string }; extraPages?: { url: string }[]; fetchedAt?: string }) : null;

  return (
    <div className="space-y-6">
      <form
        className="panel flex flex-col gap-2 p-2 sm:flex-row sm:items-center"
        onSubmit={(e) => {
          e.preventDefault();
          void start();
        }}
      >
        <div className="relative flex-1">
          <Globe className="text-muted-foreground absolute top-1/2 left-3 size-4 -translate-y-1/2" />
          <Input
            aria-label="Website URL"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="yourbusiness.com"
            className="h-10 border-0 bg-transparent pl-9 shadow-none focus-visible:ring-0"
          />
        </div>
        <Button type="submit" size="lg" disabled={running || url.trim().length < 3}>
          {running ? "Analyzing…" : "Analyze website"} <ArrowRight />
        </Button>
      </form>

      <div className="grid gap-6 lg:grid-cols-[15rem_minmax(0,1fr)]">
        <aside className="lg:sticky lg:top-20 lg:self-start" data-no-print>
          <p className="section-label px-2 pb-1.5">Saved audits</p>
          {audits.length === 0 ? (
            <p className="text-muted-foreground px-2 text-[0.8125rem]">None yet.</p>
          ) : (
            <ul className="space-y-px">
              {audits.map((audit) => (
                <li key={audit.id}>
                  <Link
                    href={`/app/intelligence?audit=${audit.id}`}
                    className={cn("block rounded-lg px-2 py-1.5 transition-colors", selected?.id === audit.id ? "bg-secondary" : "hover:bg-muted/70")}
                  >
                    <span className="block truncate text-[0.8125rem]">{hostnameOf(audit.url)}</span>
                    <span className="text-muted-foreground block text-[0.6875rem]"><TimeAgo date={audit.created_at} /></span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </aside>

        <div className="min-w-0">
          <AnimatePresence mode="wait">
            {running ? (
              <WorkflowProgress key="progress" state={run} title={`Analyzing ${hostnameOf(url.startsWith("http") ? url : `https://${url}`)}`} />
            ) : (
              <motion.div key={selected?.id ?? "none"} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
                {run.status === "error" && <div className="mb-4"><ErrorNote message={run.error!} code={run.errorCode} onRetry={() => void start()} /></div>}
                {selected && report ? (
                  <article>
                    <header className="mb-5 flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0">
                        <h2 className="truncate text-lg font-medium tracking-tight">{hostnameOf(selected.url)}</h2>
                        <p className="text-muted-foreground text-xs">
                          {formatDate(selected.created_at)} · Pages read:{" "}
                          {[pages?.home?.url, ...(pages?.extraPages?.map((p) => p.url) ?? [])].filter(Boolean).map((u, i) => (
                            <a key={u} href={u} target="_blank" rel="noreferrer noopener" className="inline-flex items-center gap-0.5 underline-offset-2 hover:underline">
                              {i > 0 && ", "}{new URL(u!).pathname === "/" ? "homepage" : new URL(u!).pathname}<ExternalLink className="size-2.5" />
                            </a>
                          ))}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5" data-no-print>
                        <ShareButton entityType="audit" entityId={selected.id} />
                        <CopyButton text={toMarkdown(`Audit of ${hostnameOf(selected.url)}`, VIEWS.website_audit, report)} label="Copy all" className="mr-2" />
                        {canExport && (
                          <>
                            <Button size="sm" variant="outline" onClick={() => downloadText(`audit-${hostnameOf(selected.url)}.md`, toMarkdown(`Audit of ${hostnameOf(selected.url)}`, VIEWS.website_audit, report))}>
                              <Download /> Export
                            </Button>
                            <Button size="sm" variant="ghost" onClick={() => window.print()} aria-label="Print"><Printer /></Button>
                          </>
                        )}
                        <Button size="sm" variant="ghost" onClick={() => setConfirmDelete(true)} aria-label="Delete audit"><Trash2 /></Button>
                      </div>
                    </header>
                    <PreviewBanner show={selected.is_fallback} />
                    {run.result && <ContextChips sources={run.result.sources} />}
                    <StructuredView blocks={VIEWS.website_audit} output={report} recStatuses={recStatuses} />
                    <div className="panel mt-8 flex flex-wrap items-center justify-between gap-3 p-4" data-no-print>
                      <div>
                        <p className="text-sm font-medium">Talk it through</p>
                        <p className="text-muted-foreground text-[0.8125rem]">The Growth Strategist has read this audit.</p>
                      </div>
                      <Link
                        href={`/app/strategist?ask=${encodeURIComponent(`Looking at my latest audit of ${hostnameOf(selected.url)}, what should I fix first and why?`)}`}
                        className={buttonVariants({ variant: "outline" })}
                      >
                        <MessagesSquare /> Ask the Strategist
                      </Link>
                    </div>
                    <ConfirmDialog
                      open={confirmDelete}
                      onOpenChange={setConfirmDelete}
                      title="Delete this audit?"
                      body="The report will be removed. Tasks you've already created from it stay in place."
                      onConfirm={async () => {
                        const { ok } = await toastAction(deleteAudit(selected.id));
                        if (ok) {
                          router.push("/app/intelligence");
                          router.refresh();
                        }
                      }}
                    />
                  </article>
                ) : (
                  run.status !== "error" && (
                    <EmptyState
                      icon={Globe}
                      title="Run your first audit"
                      body="Enter a public URL above. Growth OS reads the homepage and pricing page, reports what it finds, and labels what it verified versus what it's assuming."
                      className="min-h-80 justify-center"
                    />
                  )
                )}
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </div>
  );
}
