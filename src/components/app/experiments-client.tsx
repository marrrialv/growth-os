"use client";

import { FlaskConical, Plus, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { AppSelect } from "@/components/ui/app-select";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { createExperiment, deleteExperiment, updateExperiment } from "@/lib/actions/platform";
import type { Experiment } from "@/lib/domain";
import { cn, formatDate } from "@/lib/utils";
import { Comments } from "./comments";
import { ConfirmDialog, EmptyState, Field, toastAction } from "./primitives";

const STATUSES: { id: Experiment["status"]; label: string }[] = [
  { id: "idea", label: "Ideas" },
  { id: "planned", label: "Planned" },
  { id: "running", label: "Running" },
  { id: "completed", label: "Completed" },
  { id: "abandoned", label: "Abandoned" },
];

const OUTCOME: Record<NonNullable<Experiment["outcome"]>, { label: string; className: string }> = {
  improved: { label: "Measured improvement", className: "bg-forest-soft text-forest-ink" },
  worse: { label: "Measured decline", className: "bg-clay-soft text-clay-ink" },
  inconclusive: { label: "Inconclusive", className: "bg-muted text-muted-foreground" },
};

export function ExperimentsClient({ experiments, metrics, canEdit }: { experiments: Experiment[]; metrics: { id: string; label: string }[]; canEdit: boolean }) {
  const [editing, setEditing] = useState<Experiment | "new" | null>(null);
  return (
    <div className="space-y-5">
      {canEdit && (
        <div className="flex justify-end"><Button onClick={() => setEditing("new")}><Plus /> New experiment</Button></div>
      )}
      {experiments.length === 0 ? (
        <EmptyState
          icon={FlaskConical}
          title="No experiments yet"
          body="Write down what you think will work, then test it. A result only counts once real before and after numbers are recorded. Recommendations can also become experiments."
          action={canEdit ? <Button onClick={() => setEditing("new")}><Plus /> New experiment</Button> : undefined}
          className="min-h-80 justify-center"
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-5">
          {STATUSES.map((status) => {
            const rows = experiments.filter((x) => x.status === status.id);
            return (
              <section key={status.id} className="bg-secondary/40 min-w-0 rounded-xl p-2" aria-label={status.label}>
                <h2 className="px-1.5 py-1 text-[0.8125rem] font-medium">{status.label} <span className="text-muted-foreground ml-0.5 text-xs font-normal tabular-nums">{rows.length}</span></h2>
                <ul className="mt-1 min-h-14 space-y-1.5">
                  {rows.map((x) => (
                    <li key={x.id}>
                      <button onClick={() => setEditing(x)} className="bg-card hover:border-primary w-full rounded-lg border p-2.5 text-left shadow-[var(--shadow-panel)] transition-colors">
                        <span className="block text-[0.8125rem] leading-snug font-medium">{x.title}</span>
                        {x.hypothesis && <span className="text-muted-foreground mt-1 line-clamp-2 block text-xs">{x.hypothesis}</span>}
                        <span className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[0.6875rem]">
                          {x.outcome && <span className={cn("rounded-md px-1.5 py-0.5 font-medium", OUTCOME[x.outcome].className)}>{OUTCOME[x.outcome].label}</span>}
                          {x.baseline_value != null && x.result_value != null && <span className="text-muted-foreground tabular-nums">{x.baseline_value} → {x.result_value}</span>}
                          {x.status === "running" && x.end_date && <span className="text-muted-foreground">Ends {formatDate(x.end_date, { month: "short", day: "numeric" })}</span>}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
            );
          })}
        </div>
      )}
      <ExperimentDialog key={editing === "new" ? "new" : editing?.id ?? "closed"} experiment={editing} metrics={metrics} canEdit={canEdit} onClose={() => setEditing(null)} />
    </div>
  );
}

function ExperimentDialog({ experiment, metrics, canEdit, onClose }: { experiment: Experiment | "new" | null; metrics: { id: string; label: string }[]; canEdit: boolean; onClose: () => void }) {
  const router = useRouter();
  const x = experiment && experiment !== "new" ? experiment : null;
  const [form, setForm] = useState({
    title: x?.title ?? "",
    problem: x?.problem ?? "",
    hypothesis: x?.hypothesis ?? "",
    proposed_change: x?.proposed_change ?? "",
    expected_impact: x?.expected_impact ?? "",
    confidence: x?.confidence ?? "medium",
    measurement: x?.measurement ?? "",
    metric_id: x?.metric_id ?? "none",
    status: x?.status ?? "idea",
    start_date: x?.start_date ?? "",
    end_date: x?.end_date ?? "",
    baseline_value: x?.baseline_value?.toString() ?? "",
    result_value: x?.result_value?.toString() ?? "",
    sample_notes: x?.sample_notes ?? "",
    outcome: x?.outcome ?? "none",
    result_summary: x?.result_summary ?? "",
  });
  const set = <K extends keyof typeof form>(key: K, value: (typeof form)[K]) => setForm((f) => ({ ...f, [key]: value }));
  const [pending, start] = useTransition();
  const [confirm, setConfirm] = useState(false);
  const number = (v: string) => (v.trim() === "" ? null : Number(v));
  const hasNumbers = form.baseline_value.trim() !== "" && form.result_value.trim() !== "";

  return (
    <>
      <Dialog open={Boolean(experiment)} onOpenChange={(open) => !open && onClose()}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader><DialogTitle>{x ? "Experiment" : "New experiment"}</DialogTitle></DialogHeader>
          <form
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              start(async () => {
                const fields = {
                  ...form,
                  metric_id: form.metric_id === "none" ? null : form.metric_id,
                  start_date: form.start_date || null,
                  end_date: form.end_date || null,
                  baseline_value: number(form.baseline_value),
                  result_value: number(form.result_value),
                  outcome: form.outcome === "none" ? null : form.outcome,
                };
                const { ok } = await toastAction<unknown>(x ? updateExperiment(x.id, fields) : createExperiment(fields), "Saved");
                if (ok) {
                  onClose();
                  router.refresh();
                }
              });
            }}
          >
            <Field label="Name" htmlFor="x-title"><Input id="x-title" value={form.title} onChange={(e) => set("title", e.target.value)} required autoFocus={!x} /></Field>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="The problem" htmlFor="x-problem"><Textarea id="x-problem" rows={2} value={form.problem} onChange={(e) => set("problem", e.target.value)} /></Field>
              <Field label="What you think will happen" htmlFor="x-hyp" hint="If we change X, then Y will happen, because Z."><Textarea id="x-hyp" rows={2} value={form.hypothesis} onChange={(e) => set("hypothesis", e.target.value)} /></Field>
              <Field label="What you'll change" htmlFor="x-change"><Textarea id="x-change" rows={2} value={form.proposed_change} onChange={(e) => set("proposed_change", e.target.value)} /></Field>
              <Field label="Expected effect" htmlFor="x-impact" hint="An expectation, not a result."><Textarea id="x-impact" rows={2} value={form.expected_impact} onChange={(e) => set("expected_impact", e.target.value)} /></Field>
            </div>
            <div className="grid gap-3 sm:grid-cols-3">
              <Field label="Status" htmlFor="x-status"><AppSelect id="x-status" value={form.status} onChange={(v) => set("status", v as Experiment["status"])} options={STATUSES.map((s) => ({ value: s.id, label: s.label }))} /></Field>
              <Field label="Confidence" htmlFor="x-conf"><AppSelect id="x-conf" value={form.confidence} onChange={(v) => set("confidence", v as Experiment["confidence"])} options={["high", "medium", "low"].map((v) => ({ value: v, label: v[0].toUpperCase() + v.slice(1) }))} /></Field>
              <Field label="Metric" htmlFor="x-metric"><AppSelect id="x-metric" value={form.metric_id} onChange={(v) => set("metric_id", v)} options={[{ value: "none", label: "None" }, ...metrics.map((m) => ({ value: m.id, label: m.label }))]} /></Field>
              <Field label="Start" htmlFor="x-start"><Input id="x-start" type="date" value={form.start_date} onChange={(e) => set("start_date", e.target.value)} /></Field>
              <Field label="End" htmlFor="x-end"><Input id="x-end" type="date" value={form.end_date} onChange={(e) => set("end_date", e.target.value)} /></Field>
            </div>
            <Field label="How you'll measure it" htmlFor="x-measure"><Input id="x-measure" value={form.measurement} onChange={(e) => set("measurement", e.target.value)} /></Field>

            <fieldset className="space-y-3 rounded-lg border p-3">
              <legend className="px-1 text-[0.8125rem] font-medium">Measured result</legend>
              <div className="grid gap-3 sm:grid-cols-3">
                <Field label="Before" htmlFor="x-before"><Input id="x-before" type="number" step="any" value={form.baseline_value} onChange={(e) => set("baseline_value", e.target.value)} /></Field>
                <Field label="After" htmlFor="x-after"><Input id="x-after" type="number" step="any" value={form.result_value} onChange={(e) => set("result_value", e.target.value)} /></Field>
                <Field label="Outcome" htmlFor="x-outcome">
                  <AppSelect id="x-outcome" value={form.outcome} onChange={(v) => set("outcome", v as typeof form.outcome)} options={[{ value: "none", label: "Not measured yet" }, { value: "inconclusive", label: "Inconclusive" }, ...(hasNumbers ? [{ value: "improved", label: "Improved" }, { value: "worse", label: "Got worse" }] : [])]} />
                </Field>
              </div>
              <p className="text-muted-foreground text-xs leading-snug">{hasNumbers ? "A before and after shows what changed, not necessarily why. Note anything else that happened during the test." : "Enter before and after numbers to record an improvement or decline."}</p>
              <Field label="Sample and context" htmlFor="x-sample"><Input id="x-sample" value={form.sample_notes} onChange={(e) => set("sample_notes", e.target.value)} placeholder="e.g. 2 weeks, 1,400 visitors, ran alongside a sale" /></Field>
              <Field label="What you learned" htmlFor="x-summary"><Textarea id="x-summary" rows={2} value={form.result_summary} onChange={(e) => set("result_summary", e.target.value)} /></Field>
            </fieldset>

            {x && <Comments entityType="experiment" entityId={x.id} />}

            {canEdit && (
              <DialogFooter className="items-center sm:justify-between">
                {x ? <Button type="button" variant="ghost" size="sm" onClick={() => setConfirm(true)}><Trash2 /> Delete</Button> : <span />}
                <Button type="submit" disabled={pending || !form.title.trim()}>{pending ? "Saving…" : "Save"}</Button>
              </DialogFooter>
            )}
          </form>
        </DialogContent>
      </Dialog>
      {x && (
        <ConfirmDialog
          open={confirm}
          onOpenChange={setConfirm}
          title="Delete this experiment?"
          body={`"${x.title}" and its results will be removed.`}
          onConfirm={async () => {
            const { ok } = await toastAction(deleteExperiment(x.id));
            if (ok) {
              onClose();
              router.refresh();
            }
          }}
        />
      )}
    </>
  );
}
