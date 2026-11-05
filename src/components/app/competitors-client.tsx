"use client";

import { motion } from "motion/react";
import { ExternalLink, FileBarChart, History, Plus, RefreshCw, Swords, Trash2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { addCompetitor, deleteCompetitor, deleteCompetitorReport } from "@/lib/actions/library";
import { refreshCompetitorNow } from "@/lib/actions/platform";
import { useWorkflow } from "@/lib/ai/client";
import { VIEWS } from "@/lib/ai/views";
import type { Competitor } from "@/lib/domain";
import { cn, formatDate, hostnameOf } from "@/lib/utils";
import { ConfirmDialog, EmptyState, ErrorNote, EvidenceBadge, Field, PreviewBanner, WorkflowProgress, toastAction } from "./primitives";
import { ShareButton } from "./share-button";
import { StructuredView } from "./structured-view";
import type { RecStatuses } from "./studio";

export type CompetitorReport = {
  id: string;
  title: string;
  report: Record<string, unknown>;
  is_fallback: boolean;
  created_at: string;
};

const FIELDS: [string, string][] = [
  ["Positioning", "positioning"],
  ["Messaging", "messaging"],
  ["Products", "products"],
  ["Pricing", "pricing"],
  ["Target audience", "target_audience"],
  ["Content strategy", "content_strategy"],
  ["Differentiation", "differentiation"],
  ["Website structure", "website_structure"],
  ["Visible marketing", "marketing_approaches"],
];

export type CompetitorSnapshot = { id: string; changes: { label: string; before: string; after: string }[]; source_url: string; created_at: string };

type FieldValue = { finding: string; status: string; source: string };

export function CompetitorsClient({
  competitors,
  reports,
  selectedCompetitor,
  selectedReport,
  recStatuses,
  limit,
  history,
}: {
  history: CompetitorSnapshot[];
  competitors: Competitor[];
  reports: CompetitorReport[];
  selectedCompetitor: Competitor | null;
  selectedReport: CompetitorReport | null;
  recStatuses: RecStatuses;
  limit: number;
}) {
  const router = useRouter();
  const analyze = useWorkflow("competitor_analyze");
  const compare = useWorkflow("competitor_compare");
  const [adding, setAdding] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState<{ kind: "competitor" | "report"; id: string; name: string } | null>(null);

  const runAnalyze = async (id: string) => {
    const result = await analyze.run({ competitorId: id });
    if (result?.href) {
      router.push(result.href);
      router.refresh();
    }
  };
  const runCompare = async () => {
    const result = await compare.run({ competitorIds: competitors.filter((c) => c.analysis).map((c) => c.id).slice(0, 6) });
    if (result?.href) {
      router.push(result.href);
      router.refresh();
    }
  };

  const busy = analyze.status === "running" || compare.status === "running";
  const analyzedCount = competitors.filter((c) => c.analysis).length;
  const analysis = selectedCompetitor?.analysis as (Record<string, FieldValue> & { summary?: string }) | null | undefined;
  const reportRows = selectedReport?.report.rows as { dimension: string; you: string; them: { competitor: string; value: string; status: string }[] }[] | undefined;

  return (
    <div className="grid gap-6 lg:grid-cols-[16rem_minmax(0,1fr)]">
      <aside className="space-y-5 lg:sticky lg:top-20 lg:self-start">
        <div>
          <div className="flex items-center justify-between px-2 pb-1.5">
            <p className="section-label">Competitors ({competitors.length}/{limit})</p>
            <button onClick={() => setAdding(true)} className="text-muted-foreground hover:text-foreground p-0.5" aria-label="Add competitor"><Plus className="size-3.5" /></button>
          </div>
          <ul className="space-y-px">
            {competitors.map((c) => (
              <li key={c.id}>
                <Link href={`/app/competitors?competitor=${c.id}`} className={cn("block rounded-lg px-2 py-1.5 transition-colors", selectedCompetitor?.id === c.id ? "bg-secondary" : "hover:bg-muted/70")}>
                  <span className="block truncate text-[0.8125rem]">{c.name}</span>
                  <span className="text-muted-foreground block truncate text-[0.6875rem]">
                    {c.analyzed_at ? `Analyzed ${formatDate(c.analyzed_at, { month: "short", day: "numeric" })}` : "Not analyzed"}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
          <Button variant="outline" size="sm" className="mt-2 w-full" onClick={runCompare} disabled={busy || analyzedCount === 0}>
            <FileBarChart /> Compare with my business
          </Button>
        </div>
        {reports.length > 0 && (
          <div>
            <p className="section-label px-2 pb-1.5">Reports</p>
            <ul className="space-y-px">
              {reports.map((r) => (
                <li key={r.id}>
                  <Link href={`/app/competitors?report=${r.id}`} className={cn("block rounded-lg px-2 py-1.5 transition-colors", selectedReport?.id === r.id ? "bg-secondary" : "hover:bg-muted/70")}>
                    <span className="line-clamp-2 text-[0.8125rem] leading-snug">{r.title}</span>
                    <span className="text-muted-foreground text-[0.6875rem]">{formatDate(r.created_at, { month: "short", day: "numeric" })}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        )}
      </aside>

      <div className="min-w-0">
        {analyze.status === "error" && <div className="mb-4"><ErrorNote message={analyze.error!} code={analyze.errorCode} /></div>}
        {compare.status === "error" && <div className="mb-4"><ErrorNote message={compare.error!} code={compare.errorCode} /></div>}

        {analyze.status === "running" ? (
          <WorkflowProgress state={analyze} title="Reading their public pages" />
        ) : compare.status === "running" ? (
          <WorkflowProgress state={compare} title="Building the comparison" />
        ) : selectedReport ? (
          <motion.div key={selectedReport.id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}>
            <div className="mb-4 flex items-start justify-between gap-3">
              <div>
                <h2 className="text-lg font-medium tracking-tight">{selectedReport.title}</h2>
                <p className="text-muted-foreground text-xs">{formatDate(selectedReport.created_at)}</p>
              </div>
              <ShareButton entityType="competitor_report" entityId={selectedReport.id} className="ml-auto" />
              <Button size="sm" variant="ghost" onClick={() => setConfirmDelete({ kind: "report", id: selectedReport.id, name: selectedReport.title })} aria-label="Delete report"><Trash2 /></Button>
            </div>
            <PreviewBanner show={selectedReport.is_fallback} />
            {reportRows?.length ? (
              <div className="panel mb-7 overflow-x-auto">
                <table className="w-full min-w-[36rem] text-[0.8125rem]">
                  <thead>
                    <tr className="border-b text-left">
                      <th className="p-3 font-medium" scope="col"><span className="sr-only">Dimension</span></th>
                      <th className="p-3 font-medium" scope="col">You</th>
                      {reportRows[0].them.map((t) => (<th key={t.competitor} className="p-3 font-medium" scope="col">{t.competitor}</th>))}
                    </tr>
                  </thead>
                  <tbody className="divide-y align-top">
                    {reportRows.map((row) => (
                      <tr key={row.dimension}>
                        <th scope="row" className="text-muted-foreground p-3 text-left font-normal whitespace-nowrap">{row.dimension}</th>
                        <td className="p-3 leading-relaxed">{row.you}</td>
                        {row.them.map((t) => (
                          <td key={t.competitor} className="p-3 leading-relaxed">
                            <EvidenceBadge level={t.status} />
                            {t.status !== "unavailable" && <span className="mt-1 block">{t.value}</span>}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : null}
            <StructuredView blocks={VIEWS.competitor_compare} output={selectedReport.report} recStatuses={recStatuses} />
          </motion.div>
        ) : selectedCompetitor ? (
          <motion.div key={selectedCompetitor.id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}>
            <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <h2 className="text-lg font-medium tracking-tight">{selectedCompetitor.name}</h2>
                <a href={selectedCompetitor.website_url} target="_blank" rel="noreferrer noopener" className="text-muted-foreground inline-flex items-center gap-1 text-xs underline-offset-2 hover:underline">
                  {hostnameOf(selectedCompetitor.website_url)} <ExternalLink className="size-2.5" />
                </a>
              </div>
              <div className="flex items-center gap-1.5">
                <RefreshButton id={selectedCompetitor.id} disabled={busy} />
                <Button size="sm" onClick={() => void runAnalyze(selectedCompetitor.id)} disabled={busy}>
                  <RefreshCw /> {analysis ? "Re-analyze" : "Analyze"}
                </Button>
                <Button size="sm" variant="ghost" onClick={() => setConfirmDelete({ kind: "competitor", id: selectedCompetitor.id, name: selectedCompetitor.name })} aria-label="Delete competitor"><Trash2 /></Button>
              </div>
            </div>
            {selectedCompetitor.notes && <p className="text-muted-foreground mb-4 text-[0.8125rem]">Your notes: {selectedCompetitor.notes}</p>}
            {analysis ? (
              <>
                <PreviewBanner show={selectedCompetitor.is_fallback} />
                {analysis.summary && <p className="prose-output mb-5">{String(analysis.summary)}</p>}
                <dl className="panel divide-y">
                  {FIELDS.map(([label, key]) => {
                    const f = analysis[key];
                    return (
                      <div key={key} className="grid gap-1.5 px-4 py-3 sm:grid-cols-[9.5rem_5.5rem_1fr] sm:gap-3">
                        <dt className="text-muted-foreground text-[0.8125rem]">{label}</dt>
                        <div><EvidenceBadge level={f?.status ?? "unavailable"} /></div>
                        <dd className="min-w-0 text-[0.8125rem] leading-relaxed break-words">
                          {f?.finding || <span className="text-muted-foreground">No public evidence found.</span>}
                        </dd>
                      </div>
                    );
                  })}
                </dl>
                <p className="text-muted-foreground mt-2 text-xs">Read from public pages on {selectedCompetitor.analyzed_at ? formatDate(selectedCompetitor.analyzed_at) : "an unknown date"}. Pages may have changed since.</p>
                <ChangeHistory history={history} />
              </>
            ) : (
              <EmptyState icon={Swords} title="Not analyzed yet" body="Growth OS will read this competitor's public homepage and pricing page, and mark anything it can't find as unavailable." action={<Button onClick={() => void runAnalyze(selectedCompetitor.id)}>Analyze now</Button>} />
            )}
          </motion.div>
        ) : (
          <EmptyState
            icon={Swords}
            title="Add your first competitor"
            body="See how they position and price themselves, based only on what's public. Anything unverifiable is labeled as such."
            action={<Button onClick={() => setAdding(true)}><Plus /> Add competitor</Button>}
            className="min-h-80 justify-center"
          />
        )}
      </div>

      <AddCompetitorDialog
        open={adding}
        onOpenChange={setAdding}
        onAdded={(id) => {
          router.push(`/app/competitors?competitor=${id}`);
          router.refresh();
        }}
      />
      <ConfirmDialog
        open={Boolean(confirmDelete)}
        onOpenChange={(open) => !open && setConfirmDelete(null)}
        title={`Delete ${confirmDelete?.name ?? ""}?`}
        body="This removes the saved analysis. It can't be undone."
        onConfirm={async () => {
          if (!confirmDelete) return;
          const { ok } = await toastAction(confirmDelete.kind === "competitor" ? deleteCompetitor(confirmDelete.id) : deleteCompetitorReport(confirmDelete.id));
          if (ok) {
            router.push("/app/competitors");
            router.refresh();
          }
        }}
      />
    </div>
  );
}

function RefreshButton({ id, disabled }: { id: string; disabled: boolean }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <Button
      size="sm"
      variant="outline"
      disabled={disabled || pending}
      onClick={() =>
        start(async () => {
          const { ok, data } = await toastAction(refreshCompetitorNow(id));
          if (ok && data) {
            toast.success(data.first ? "First reading saved. Future checks compare against it." : data.changes ? `${data.changes} change${data.changes === 1 ? "" : "s"} found` : "No changes on their public pages");
            router.refresh();
          }
        })
      }
    >
      <History /> {pending ? "Checking…" : "Check for changes"}
    </Button>
  );
}

function ChangeHistory({ history }: { history: CompetitorSnapshot[] }) {
  const changes = history.filter((h) => h.changes?.length);
  return (
    <section className="mt-7">
      <h3 className="section-label mb-2">What changed</h3>
      {changes.length === 0 ? (
        <p className="text-muted-foreground rounded-xl border border-dashed px-4 py-5 text-center text-[0.8125rem]">{history.length ? "No changes seen on their public pages yet." : "Nothing to compare yet. Readings are saved each time their pages are checked."}</p>
      ) : (
        <ul className="panel divide-y">
          {changes.map((h) => (
            <li key={h.id} className="px-4 py-3 text-[0.8125rem] leading-relaxed">
              <p className="text-muted-foreground text-xs">{formatDate(h.created_at)} · <span className="break-all">{h.source_url}</span></p>
              {h.changes.map((c) => (
                <p key={c.label} className="mt-1"><span className="font-medium">{c.label}:</span> <span className="text-muted-foreground line-through">{c.before || "nothing"}</span> → {c.after || "removed"}</p>
              ))}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function AddCompetitorDialog({ open, onOpenChange, onAdded }: { open: boolean; onOpenChange: (open: boolean) => void; onAdded: (id: string) => void }) {
  const [name, setName] = useState("");
  const [url, setUrl] = useState("");
  const [notes, setNotes] = useState("");
  const [pending, start] = useTransition();
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader><DialogTitle>Add a competitor</DialogTitle></DialogHeader>
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            start(async () => {
              const { ok, data } = await toastAction(addCompetitor({ name, website_url: url, notes }), "Competitor added");
              if (ok && data) {
                setName("");
                setUrl("");
                setNotes("");
                onOpenChange(false);
                onAdded(data.id);
              }
            });
          }}
        >
          <Field label="Name" htmlFor="comp-name"><Input id="comp-name" value={name} onChange={(e) => setName(e.target.value)} required autoFocus /></Field>
          <Field label="Website" htmlFor="comp-url"><Input id="comp-url" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="competitor.com" required /></Field>
          <Field label="Your notes" htmlFor="comp-notes" hint="Optional. Treated as something you reported, not verified fact."><Textarea id="comp-notes" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} /></Field>
          <DialogFooter><Button type="submit" disabled={pending}>{pending ? "Adding…" : "Add competitor"}</Button></DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
