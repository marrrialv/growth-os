"use client";

import { AnimatePresence, motion } from "motion/react";
import { ArrowDownRight, ArrowUpRight, BarChart3, BellRing, FileUp, Info, Minus, Plus, Sparkles, Table2, Target, Trash2, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useMemo, useRef, useState, useTransition } from "react";
import { toast } from "sonner";
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Button } from "@/components/ui/button";
import { AppSelect } from "@/components/ui/app-select";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { addMetric, clearDemoMetrics, createGoal, deleteGoal, deleteSnapshot, loadDemoMetrics, recordMetric, removeMetric, setGoalStatus } from "@/lib/actions/library";
import { addCustomMetric, importMetricCsv, setMetricAlerts } from "@/lib/actions/platform";
import { useWorkflow } from "@/lib/ai/client";
import { VIEWS } from "@/lib/ai/views";
import type { GoalProgress, MetricSeries } from "@/lib/analytics";
import type { GeneratedAsset, MetricDef } from "@/lib/domain";
import { cn, daysSince, formatDate, formatMetric, isoDate } from "@/lib/utils";
import { ConfirmDialog, EmptyState, ErrorNote, Field, LockedModule, PreviewBanner, WorkflowProgress, toastAction } from "./primitives";
import { StructuredView } from "./structured-view";

const SOURCE_LABEL: Record<string, string> = { manual: "Entered by hand", csv: "CSV import", demo: "Demo data", stripe: "Stripe", google_analytics: "Google Analytics", search_console: "Search Console", shopify: "Shopify" };

/** Where a number came from and how old it is, shown wherever it appears. */
function SourceNote({ series }: { series: MetricSeries }) {
  if (!series.latestDate) return null;
  const days = daysSince(series.latestDate);
  const stale = days > 45;
  return (
    <span className={cn("block truncate text-[0.6875rem]", stale ? "text-amber-ink" : "text-muted-foreground")} suppressHydrationWarning>
      {series.metric.is_demo ? "Demo data" : SOURCE_LABEL[series.metric.source] ?? series.metric.source}{stale ? `, ${days} days old` : ""}
    </span>
  );
}

function CsvImport({ onDone }: { onDone: () => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [pending, start] = useTransition();
  return (
    <>
      <input
        ref={input}
        type="file"
        accept=".csv,text/csv"
        className="hidden"
        aria-label="Choose a CSV file"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (!file) return;
          start(async () => {
            const { ok, data } = await toastAction(importMetricCsv(await file.text()));
            if (ok && data) {
              if (data.skipped.length) toast.warning(`Imported ${data.imported} values. ${data.skipped.length} rows were skipped: ${data.skipped[0]}`);
              else toast.success(`Imported ${data.imported} values`);
              onDone();
            }
            if (input.current) input.current.value = "";
          });
        }}
      />
      <Button size="sm" variant="outline" disabled={pending} onClick={() => input.current?.click()} title="Columns: date, metric, value"><FileUp /> {pending ? "Importing…" : "Import CSV"}</Button>
    </>
  );
}

export function AnalyticsClient({
  series,
  suggested,
  goals,
  summary,
  canSummarize,
  summaryPlanName,
  recStatuses,
}: {
  series: MetricSeries[];
  suggested: MetricDef[];
  goals: GoalProgress[];
  summary: GeneratedAsset | null;
  canSummarize: boolean;
  summaryPlanName: string;
  recStatuses: Record<string, { status: string; task_id: string | null }>;
}) {
  const router = useRouter();
  const [activeId, setActiveId] = useState<string | null>(series.find((s) => s.points.length)?.metric.id ?? series[0]?.metric.id ?? null);
  const [recordFor, setRecordFor] = useState<MetricSeries | null>(null);
  const [goalOpen, setGoalOpen] = useState(false);
  const [metricOpen, setMetricOpen] = useState(false);
  const [customOpen, setCustomOpen] = useState(false);
  const [alertFor, setAlertFor] = useState<MetricSeries | null>(null);
  const [showTable, setShowTable] = useState(false);
  const [pending, start] = useTransition();
  const run = useWorkflow("analytics_summary");

  const hasDemo = series.some((s) => s.metric.is_demo);
  const active = series.find((s) => s.metric.id === activeId) ?? series[0];
  const attention = series.filter((s) => s.improving === false);
  const available = suggested.filter((m) => !series.some((s) => s.metric.key === m.key));

  const refresh = () => router.refresh();
  const generate = async () => {
    await run.run({});
    refresh();
  };

  if (series.length === 0) {
    return (
      <>
        <div className="panel p-5">
          <h2 className="text-sm font-medium">Pick the numbers to track</h2>
          <p className="text-muted-foreground mt-1 text-[0.8125rem]">These matter most for your kind of business. Enter values yourself, import a CSV or connect a service, so charts only ever show real numbers.</p>
          <div className="mt-4 flex flex-wrap gap-1.5">
            {suggested.map((m) => (
              <Button key={m.key} variant="outline" size="sm" disabled={pending} onClick={() => start(async () => { const { ok } = await toastAction(addMetric(m.key)); if (ok) refresh(); })}>
                <Plus /> {m.label}
              </Button>
            ))}
            <Button variant="ghost" size="sm" onClick={() => setCustomOpen(true)}><Plus /> Your own metric</Button>
            <CsvImport onDone={refresh} />
          </div>
          <CustomMetricDialog open={customOpen} onOpenChange={setCustomOpen} onSaved={refresh} />
        </div>
        <button
          className="text-muted-foreground hover:text-foreground mt-3 text-[0.8125rem] underline underline-offset-2 transition-colors"
          disabled={pending}
          onClick={() => start(async () => { const { ok } = await toastAction(loadDemoMetrics(), "Demo data added and labeled"); if (ok) refresh(); })}
        >
          Or explore with clearly labeled demo data
        </button>
      </>
    );
  }

  return (
    <div className="space-y-6">
      {hasDemo && (
        <div className="bg-amber-soft text-amber-ink flex flex-wrap items-center justify-between gap-2 rounded-lg px-3.5 py-2.5 text-[0.8125rem]" role="note">
          <span><strong className="font-medium">Demo data.</strong> These sample numbers aren&apos;t your business, and are labeled that way everywhere they&apos;re used, including for AI.</span>
          <button className="font-medium underline underline-offset-2" onClick={() => start(async () => { const { ok } = await toastAction(clearDemoMetrics(), "Demo data removed"); if (ok) refresh(); })}>Remove demo data</button>
        </div>
      )}

      <div className="grid grid-cols-[repeat(auto-fit,minmax(11rem,1fr))] gap-px overflow-hidden rounded-xl border bg-border">
        {series.map((s) => {
          const isActive = active?.metric.id === s.metric.id;
          return (
            <button
              key={s.metric.id}
              onClick={() => setActiveId(s.metric.id)}
              aria-pressed={isActive}
              className={cn("relative p-4 text-left transition-colors", isActive ? "bg-card" : "bg-background hover:bg-card/70")}
            >
              {isActive && <motion.span layoutId="kpi-active" className="bg-primary absolute inset-x-0 top-0 h-0.5" />}
              <span className="text-muted-foreground block truncate text-xs">{s.metric.label}</span>
              <span className="mt-1 block text-[1.375rem] font-medium tracking-tight tabular-nums">
                {s.latest === null ? <span className="text-muted-foreground">No data</span> : formatMetric(s.latest, s.metric.unit)}
              </span>
              <Change series={s} />
              <SourceNote series={s} />
            </button>
          );
        })}
        {(
          <button onClick={() => (available.length ? setMetricOpen(true) : setCustomOpen(true))} className="bg-background hover:bg-card/70 text-muted-foreground flex min-h-24 items-center justify-center gap-1.5 p-4 text-[0.8125rem] transition-colors">
            <Plus className="size-3.5" /> Add metric
          </button>
        )}
      </div>

      {active && (
        <section className="panel">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b px-4 py-3">
            <div>
              <h2 className="text-[0.8125rem] font-medium">{active.metric.label}</h2>
              <p className="text-muted-foreground text-xs">{active.points.length} data point{active.points.length === 1 ? "" : "s"}{active.latestDate ? `, latest ${formatDate(active.latestDate)}` : ""}{active.metric.description ? `. ${active.metric.description}` : ""}</p>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <CsvImport onDone={refresh} />
              <Button size="sm" variant="ghost" onClick={() => setAlertFor(active)} title="Get told when this crosses a limit"><BellRing /> {active.metric.alert_below != null || active.metric.alert_above != null ? "Limits on" : "Limits"}</Button>
              <Button size="sm" variant="ghost" onClick={() => setShowTable((v) => !v)} aria-pressed={showTable}><Table2 /> {showTable ? "Chart" : "Table"}</Button>
              <Button size="sm" onClick={() => setRecordFor(active)}><Plus /> Add value</Button>
            </div>
          </div>
          {showTable ? (
            <SnapshotTable series={active} onChanged={refresh} />
          ) : active.points.length < 2 ? (
            <div className="text-muted-foreground flex h-64 flex-col items-center justify-center gap-1 text-center text-[0.8125rem]">
              <BarChart3 className="size-4.5" />
              {active.points.length === 0 ? "Add your first value to start the trend." : "Add one more value to see a trend."}
            </div>
          ) : (
            <TrendChart series={active} />
          )}
          {!showTable && active.points.length > 0 && (
            <div className="flex justify-end border-t px-4 py-2">
              <button
                className="text-muted-foreground hover:text-destructive text-xs transition-colors"
                onClick={() => start(async () => { const { ok } = await toastAction(removeMetric(active.metric.id), "Metric removed"); if (ok) { setActiveId(null); refresh(); } })}
              >
                Stop tracking this metric
              </button>
            </div>
          )}
        </section>
      )}

      <div className="grid gap-5 lg:grid-cols-2">
        <section className="panel">
          <div className="flex items-center justify-between border-b px-4 py-3">
            <h2 className="text-[0.8125rem] font-medium">Goals</h2>
            <Button size="sm" variant="ghost" onClick={() => setGoalOpen(true)}><Plus /> Add goal</Button>
          </div>
          {goals.length === 0 ? (
            <div className="text-muted-foreground flex flex-col items-center gap-1 px-6 py-10 text-center text-[0.8125rem]">
              <Target className="size-4.5" />
              Connect a goal to a metric to track progress against it.
            </div>
          ) : (
            <ul className="divide-y">
              {goals.map(({ goal, percent, current, series: s }) => (
                <li key={goal.id} className="group px-4 py-3">
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-[0.8125rem] font-medium">{goal.title}</p>
                    <div className="flex shrink-0 gap-2 opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100">
                      <button className="text-muted-foreground hover:text-foreground text-xs" onClick={() => start(async () => { const { ok } = await toastAction(setGoalStatus(goal.id, "achieved"), "Goal marked achieved"); if (ok) refresh(); })}>Achieved</button>
                      <button aria-label="Delete goal" className="text-muted-foreground hover:text-destructive" onClick={() => start(async () => { const { ok } = await toastAction(deleteGoal(goal.id)); if (ok) refresh(); })}><X className="size-3.5" /></button>
                    </div>
                  </div>
                  {percent !== null && s ? (
                    <>
                      <div className="bg-secondary mt-2 h-1.5 overflow-hidden rounded-full">
                        <motion.div className="bg-primary h-full rounded-full" initial={{ width: 0 }} animate={{ width: `${percent}%` }} />
                      </div>
                      <p className="text-muted-foreground mt-1 text-xs tabular-nums">
                        {formatMetric(current!, s.metric.unit)} now, target {formatMetric(goal.target_value!, s.metric.unit)}
                        {goal.target_date ? ` by ${formatDate(goal.target_date)}` : ""}
                      </p>
                    </>
                  ) : (
                    <p className="text-muted-foreground mt-0.5 text-xs">{goal.target_date ? `By ${formatDate(goal.target_date)}. ` : ""}Add values to the connected metric to see progress.</p>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="panel">
          <div className="border-b px-4 py-3">
            <h2 className="text-[0.8125rem] font-medium">Needs attention</h2>
          </div>
          {attention.length === 0 ? (
            <p className="text-muted-foreground px-4 py-10 text-center text-[0.8125rem]">Nothing is moving the wrong way between your last two periods.</p>
          ) : (
            <ul className="divide-y">
              {attention.map((s) => (
                <li key={s.metric.id} className="flex items-center justify-between gap-3 px-4 py-2.5 text-[0.8125rem]">
                  <span>{s.metric.label}</span>
                  <span className="text-destructive text-xs tabular-nums">
                    {formatMetric(s.previous!, s.metric.unit)} to {formatMetric(s.latest!, s.metric.unit)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <p className="text-muted-foreground flex gap-2 text-xs leading-relaxed"><Info className="mt-0.5 size-3.5 shrink-0" /><span>A note on attribution: these charts show what happened, not why. A number rising during a campaign doesn&apos;t prove the campaign caused it, and each platform counts conversions its own way, so figures from different sources won&apos;t always match.</span></p>

      <section>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-sm font-medium">Performance summary</h2>
          {canSummarize && <Button size="sm" variant="outline" onClick={generate} disabled={run.status === "running"}><Sparkles /> {summary ? "Refresh summary" : "Write a summary"}</Button>}
        </div>
        {!canSummarize ? (
          <LockedModule feature="AI performance summaries" planName={summaryPlanName} description="Charts and comparisons are always included. Summaries explain what your numbers show, with caveats." />
        ) : (
          <AnimatePresence mode="wait">
            {run.status === "running" ? (
              <WorkflowProgress key="p" state={run} title="Reading your numbers" />
            ) : (
              <motion.div key={summary?.id ?? "empty"} initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
                {run.status === "error" && <div className="mb-3"><ErrorNote message={run.error!} code={run.errorCode} /></div>}
                {summary ? (
                  <>
                    <PreviewBanner show={summary.is_fallback} />
                    <StructuredView blocks={VIEWS.analytics_summary} output={summary.content} recStatuses={recStatuses} />
                  </>
                ) : (
                  <EmptyState icon={Sparkles} title="No summary yet" body="Once you've entered some values, a summary explains what changed and what to look at next." />
                )}
              </motion.div>
            )}
          </AnimatePresence>
        )}
      </section>

      <RecordDialog series={recordFor} onClose={() => setRecordFor(null)} onSaved={refresh} />
      <GoalDialog open={goalOpen} onOpenChange={setGoalOpen} series={series} onSaved={refresh} />
      <CustomMetricDialog open={customOpen} onOpenChange={setCustomOpen} onSaved={refresh} />
      {alertFor && <AlertDialog series={alertFor} onClose={() => setAlertFor(null)} onSaved={refresh} />}
      <Dialog open={metricOpen} onOpenChange={setMetricOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Add a metric</DialogTitle></DialogHeader>
          <div className="flex flex-wrap gap-1.5">
            <Button variant="ghost" size="sm" onClick={() => { setMetricOpen(false); setCustomOpen(true); }}><Plus /> Your own metric</Button>
            {available.map((m) => (
              <Button key={m.key} variant="outline" size="sm" disabled={pending} onClick={() => start(async () => { const { ok } = await toastAction(addMetric(m.key)); if (ok) { setMetricOpen(false); refresh(); } })}>
                <Plus /> {m.label}
              </Button>
            ))}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function CustomMetricDialog({ open, onOpenChange, onSaved }: { open: boolean; onOpenChange: (open: boolean) => void; onSaved: () => void }) {
  const [label, setLabel] = useState("");
  const [unit, setUnit] = useState("number");
  const [direction, setDirection] = useState("up");
  const [description, setDescription] = useState("");
  const [pending, start] = useTransition();
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader><DialogTitle>Track your own metric</DialogTitle></DialogHeader>
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            start(async () => {
              const { ok } = await toastAction(addCustomMetric({ label, unit, higher_is_better: direction === "up", description }), "Metric added");
              if (ok) {
                setLabel("");
                setDescription("");
                onOpenChange(false);
                onSaved();
              }
            });
          }}
        >
          <Field label="Name" htmlFor="cm-label"><Input id="cm-label" value={label} onChange={(e) => setLabel(e.target.value)} placeholder="e.g. Demo calls booked" required autoFocus /></Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Measured in" htmlFor="cm-unit"><AppSelect id="cm-unit" value={unit} onChange={setUnit} options={[{ value: "number", label: "A number" }, { value: "currency", label: "Money" }, { value: "percent", label: "A percentage" }]} /></Field>
            <Field label="Better when it goes" htmlFor="cm-dir"><AppSelect id="cm-dir" value={direction} onChange={setDirection} options={[{ value: "up", label: "Up" }, { value: "down", label: "Down" }]} /></Field>
          </div>
          <Field label="What it means" htmlFor="cm-desc" hint="Optional."><Input id="cm-desc" value={description} onChange={(e) => setDescription(e.target.value)} /></Field>
          <DialogFooter><Button type="submit" disabled={pending || !label.trim()}>Add metric</Button></DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function AlertDialog({ series, onClose, onSaved }: { series: MetricSeries; onClose: () => void; onSaved: () => void }) {
  const [below, setBelow] = useState(series.metric.alert_below?.toString() ?? "");
  const [above, setAbove] = useState(series.metric.alert_above?.toString() ?? "");
  const [pending, start] = useTransition();
  const value = (v: string) => (v.trim() === "" ? null : Number(v));
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader><DialogTitle>Limits for {series.metric.label}</DialogTitle></DialogHeader>
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            start(async () => {
              const { ok } = await toastAction(setMetricAlerts(series.metric.id, value(below), value(above)), "Limits saved");
              if (ok) {
                onClose();
                onSaved();
              }
            });
          }}
        >
          <p className="text-muted-foreground text-[0.8125rem] leading-relaxed">An automation can react when the latest value crosses one of these. Leave a box empty for no limit.</p>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Tell me if below" htmlFor="al-below"><Input id="al-below" type="number" step="any" value={below} onChange={(e) => setBelow(e.target.value)} /></Field>
            <Field label="Tell me if above" htmlFor="al-above"><Input id="al-above" type="number" step="any" value={above} onChange={(e) => setAbove(e.target.value)} /></Field>
          </div>
          <DialogFooter><Button type="submit" disabled={pending}>Save</Button></DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function Change({ series }: { series: MetricSeries }) {
  if (series.change === null) {
    return <span className="text-muted-foreground mt-1 block text-xs">{series.latest === null ? "Add a value" : "No prior period"}</span>;
  }
  const Icon = series.change > 0 ? ArrowUpRight : series.change < 0 ? ArrowDownRight : Minus;
  return (
    <span className={cn("mt-1 inline-flex items-center gap-0.5 text-xs tabular-nums", series.improving === true ? "text-primary" : series.improving === false ? "text-destructive" : "text-muted-foreground")}>
      <Icon className="size-3" aria-hidden />
      {series.change > 0 ? "+" : ""}{series.change.toFixed(1)}%<span className="text-muted-foreground ml-1">vs previous</span>
    </span>
  );
}

function TrendChart({ series }: { series: MetricSeries }) {
  const data = useMemo(() => series.points.map((p) => ({ date: p.date, value: p.value })), [series.points]);
  return (
    <motion.div key={series.metric.id} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4 }} className="h-72 px-2 pt-5 pb-2" role="img" aria-label={`${series.metric.label} over time. Use the table view for exact values.`}>
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 4, right: 14, left: 4, bottom: 0 }}>
          <defs>
            <linearGradient id="trend-fill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--primary)" stopOpacity={0.16} />
              <stop offset="100%" stopColor="var(--primary)" stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid vertical={false} stroke="var(--border)" strokeWidth={1} />
          <XAxis
            dataKey="date"
            tickLine={false}
            axisLine={false}
            tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
            tickFormatter={(d: string) => formatDate(d, { month: "short", day: "numeric" })}
            minTickGap={36}
            dy={6}
          />
          <YAxis
            tickLine={false}
            axisLine={false}
            width={56}
            tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
            tickFormatter={(v: number) => formatMetric(v, series.metric.unit)}
          />
          <Tooltip
            cursor={{ stroke: "var(--input)", strokeWidth: 1 }}
            content={({ active, payload }) => {
              if (!active || !payload?.length) return null;
              const row = payload[0].payload as { date: string; value: number };
              return (
                <div className="bg-popover rounded-lg border px-2.5 py-1.5 text-xs" style={{ boxShadow: "var(--shadow-float)" }}>
                  <p className="text-muted-foreground">{formatDate(row.date)}</p>
                  <p className="font-medium tabular-nums">{formatMetric(row.value, series.metric.unit)}</p>
                </div>
              );
            }}
          />
          <Area
            type="monotone"
            dataKey="value"
            stroke="var(--primary)"
            strokeWidth={2}
            fill="url(#trend-fill)"
            dot={data.length <= 14 ? { r: 2.5, fill: "var(--primary)", stroke: "var(--primary)" } : false}
            activeDot={{ r: 4, fill: "var(--primary)", stroke: "var(--card)", strokeWidth: 2 }}
            isAnimationActive={false}
          />
        </AreaChart>
      </ResponsiveContainer>
    </motion.div>
  );
}

function SnapshotTable({ series, onChanged }: { series: MetricSeries; onChanged: () => void }) {
  const [remove, setRemove] = useState<string | null>(null);
  const rows = [...series.points].reverse();
  if (!rows.length) return <p className="text-muted-foreground px-4 py-10 text-center text-[0.8125rem]">No values yet.</p>;
  return (
    <div className="max-h-80 overflow-y-auto">
      <table className="w-full text-[0.8125rem]">
        <thead className="bg-card sticky top-0">
          <tr className="border-b text-left">
            <th className="px-4 py-2 font-medium" scope="col">Date</th>
            <th className="px-4 py-2 font-medium" scope="col">Value</th>
            <th className="px-4 py-2 font-medium" scope="col">Note</th>
            <th scope="col"><span className="sr-only">Actions</span></th>
          </tr>
        </thead>
        <tbody className="divide-y">
          {rows.map((p) => (
            <tr key={p.id}>
              <td className="px-4 py-2">{formatDate(p.date)}</td>
              <td className="px-4 py-2 tabular-nums">{formatMetric(p.value, series.metric.unit)}{p.isDemo && <span className="bg-amber-soft text-amber-ink ml-2 rounded px-1 text-[0.625rem]">demo</span>}</td>
              <td className="text-muted-foreground px-4 py-2">{p.note}</td>
              <td className="px-4 py-2 text-right">
                <button aria-label={`Delete value from ${p.date}`} className="text-muted-foreground hover:text-destructive" onClick={() => setRemove(p.id)}><Trash2 className="size-3.5" /></button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <ConfirmDialog
        open={Boolean(remove)}
        onOpenChange={(open) => !open && setRemove(null)}
        title="Delete this value?"
        body="It will be removed from your charts and comparisons."
        onConfirm={async () => {
          const { ok } = await toastAction(deleteSnapshot(remove!));
          if (ok) onChanged();
        }}
      />
    </div>
  );
}

function RecordDialog({ series, onClose, onSaved }: { series: MetricSeries | null; onClose: () => void; onSaved: () => void }) {
  const [date, setDate] = useState(isoDate());
  const [value, setValue] = useState("");
  const [note, setNote] = useState("");
  const [pending, start] = useTransition();
  return (
    <Dialog open={Boolean(series)} onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader><DialogTitle>Add a value: {series?.metric.label}</DialogTitle></DialogHeader>
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            start(async () => {
              const { ok } = await toastAction(recordMetric({ metric_id: series!.metric.id, period_date: date, value, note }), "Saved");
              if (ok) {
                setValue("");
                setNote("");
                onClose();
                onSaved();
              }
            });
          }}
        >
          <div className="grid grid-cols-2 gap-3">
            <Field label="Date" htmlFor="rec-date"><Input id="rec-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} required /></Field>
            <Field label={series?.metric.unit === "currency" ? "Value ($)" : series?.metric.unit === "percent" ? "Value (%)" : "Value"} htmlFor="rec-value">
              <Input id="rec-value" type="number" step="any" value={value} onChange={(e) => setValue(e.target.value)} required autoFocus />
            </Field>
          </div>
          <Field label="Note" htmlFor="rec-note"><Input id="rec-note" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Optional" /></Field>
          <DialogFooter><Button type="submit" disabled={pending}>{pending ? "Saving…" : "Save value"}</Button></DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function GoalDialog({ open, onOpenChange, series, onSaved }: { open: boolean; onOpenChange: (open: boolean) => void; series: MetricSeries[]; onSaved: () => void }) {
  const [title, setTitle] = useState("");
  const [metricId, setMetricId] = useState("none");
  const [target, setTarget] = useState("");
  const [date, setDate] = useState("");
  const [pending, start] = useTransition();
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader><DialogTitle>Add a goal</DialogTitle></DialogHeader>
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            start(async () => {
              const { ok } = await toastAction(
                createGoal({ title, metric_id: metricId === "none" ? null : metricId, target_value: target === "" ? null : Number(target), target_date: date || null }),
                "Goal added",
              );
              if (ok) {
                setTitle("");
                setTarget("");
                setDate("");
                setMetricId("none");
                onOpenChange(false);
                onSaved();
              }
            });
          }}
        >
          <Field label="Goal" htmlFor="goal-title"><Input id="goal-title" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Reach $20k monthly revenue" required autoFocus /></Field>
          <Field label="Connected metric" htmlFor="goal-metric">
            <AppSelect id="goal-metric" value={metricId} onChange={setMetricId} options={[{ value: "none", label: "None" }, ...series.map((s) => ({ value: s.metric.id, label: s.metric.label }))]} />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Target value" htmlFor="goal-target"><Input id="goal-target" type="number" step="any" value={target} onChange={(e) => setTarget(e.target.value)} /></Field>
            <Field label="Target date" htmlFor="goal-date"><Input id="goal-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} /></Field>
          </div>
          <DialogFooter><Button type="submit" disabled={pending}>{pending ? "Adding…" : "Add goal"}</Button></DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
