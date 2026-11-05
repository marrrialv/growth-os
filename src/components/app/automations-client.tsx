"use client";

import { Check, CircleAlert, Clock, Play, Plus, RotateCcw, ShieldCheck, Trash2, Workflow, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { AppSelect } from "@/components/ui/app-select";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { decideRun, deleteRule, runChecksNow, saveRule } from "@/lib/actions/platform";
import { ACTIONS, RULE_TEMPLATES, TRIGGERS, describeRule, type RuleRow, type RunRow } from "@/lib/automation/catalog";
import { cn } from "@/lib/utils";
import { ConfirmDialog, EmptyState, Field, TimeAgo, toastAction } from "./primitives";

const RUN_STATUS: Record<RunRow["status"], { label: string; className: string }> = {
  awaiting_approval: { label: "Waiting for approval", className: "bg-amber-soft text-amber-ink" },
  running: { label: "Running", className: "bg-slate-soft text-slate-ink" },
  succeeded: { label: "Done", className: "bg-forest-soft text-forest-ink" },
  failed: { label: "Failed", className: "bg-clay-soft text-clay-ink" },
  retrying: { label: "Will retry", className: "bg-amber-soft text-amber-ink" },
  rejected: { label: "Rejected", className: "bg-muted text-muted-foreground" },
};

type Draft = Pick<RuleRow, "name" | "trigger_type" | "conditions" | "action_type" | "action_config" | "requires_approval" | "schedule" | "enabled"> & { id: string | null };

const EMPTY: Draft = { id: null, name: "", trigger_type: "task_overdue", conditions: {}, action_type: "notify", action_config: {}, requires_approval: false, schedule: null, enabled: true };

export function AutomationsClient({ rules, runs, metrics, canManage }: { rules: RuleRow[]; runs: RunRow[]; metrics: { id: string; label: string }[]; canManage: boolean }) {
  const router = useRouter();
  const [draft, setDraft] = useState<Draft | null>(null);
  const [pending, start] = useTransition();
  const waiting = runs.filter((r) => r.status === "awaiting_approval");
  const ruleName = (id: string) => rules.find((r) => r.id === id)?.name ?? "Deleted rule";

  const decide = (id: string, decision: "approve" | "reject" | "retry") =>
    start(async () => {
      const { ok } = await toastAction(decideRun(id, decision), decision === "approve" ? "Approved and run" : decision === "reject" ? "Rejected" : "Retried");
      if (ok) router.refresh();
    });

  return (
    <div className="space-y-7">
      <p className="text-muted-foreground max-w-3xl text-[0.8125rem] leading-relaxed">
        Automations only do what each rule below says, inside Growth OS. They can&apos;t send emails, publish content, change ads or touch your customers. Anything that spends AI credits can wait for your approval.
      </p>

      {waiting.length > 0 && (
        <section aria-label="Waiting for approval">
          <h2 className="section-label mb-2 px-1">Waiting for your approval</h2>
          <ul className="panel divide-y">
            {waiting.map((run) => (
              <li key={run.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                <ShieldCheck className="text-amber-ink size-4 shrink-0" />
                <span className="min-w-0 flex-1">
                  <span className="block text-[0.8125rem] font-medium">{ruleName(run.rule_id)}</span>
                  <span className="text-muted-foreground block text-xs">{run.summary} · <TimeAgo date={run.created_at} /></span>
                </span>
                {canManage && (
                  <span className="flex gap-1.5">
                    <Button size="sm" disabled={pending} onClick={() => decide(run.id, "approve")}><Check /> Approve</Button>
                    <Button size="sm" variant="ghost" disabled={pending} onClick={() => decide(run.id, "reject")}><X /> Reject</Button>
                  </span>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}

      <section>
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2 px-1">
          <h2 className="section-label">Rules</h2>
          {canManage && (
            <div className="flex gap-1.5">
              <Button size="sm" variant="ghost" disabled={pending} onClick={() => start(async () => {
                const { ok, data } = await toastAction(runChecksNow());
                if (ok && data) {
                  toast.success(`Checked. ${data.overdue + data.kpi + data.scheduled + data.retried} rule${data.overdue + data.kpi + data.scheduled + data.retried === 1 ? "" : "s"} fired.`);
                  router.refresh();
                }
              })}><Play /> Run checks now</Button>
              <Button size="sm" onClick={() => setDraft({ ...EMPTY })}><Plus /> New rule</Button>
            </div>
          )}
        </div>
        {rules.length === 0 ? (
          <div className="space-y-3">
            <EmptyState icon={Workflow} title="No rules yet" body="Start from one of these, or write your own." />
            {canManage && (
              <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {RULE_TEMPLATES.map((t) => {
                  const template: Draft = { ...EMPTY, ...t, schedule: "schedule" in t ? t.schedule : null, conditions: { ...t.conditions }, action_config: { ...t.action_config } };
                  return (
                    <li key={t.name}>
                      <button onClick={() => setDraft(template)} className="panel hover:border-primary h-full w-full p-3 text-left transition-colors">
                        <span className="block text-[0.8125rem] font-medium">{t.name}</span>
                        <span className="text-muted-foreground mt-0.5 block text-xs leading-snug">{describeRule(template)}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        ) : (
          <ul className="panel divide-y">
            {rules.map((rule) => (
              <li key={rule.id} className="flex items-center gap-3 px-4 py-3">
                <button className="min-w-0 flex-1 text-left" onClick={() => canManage && setDraft({ ...rule })}>
                  <span className={cn("block text-[0.8125rem] font-medium", !rule.enabled && "text-muted-foreground")}>{rule.name}</span>
                  <span className="text-muted-foreground block text-xs leading-snug">{describeRule(rule)}{rule.last_fired_at ? <> Last fired <TimeAgo date={rule.last_fired_at} />.</> : null}</span>
                </button>
                <Switch
                  aria-label={`${rule.enabled ? "Turn off" : "Turn on"} ${rule.name}`}
                  checked={rule.enabled}
                  disabled={!canManage || pending}
                  onCheckedChange={(enabled) => start(async () => { const { ok } = await toastAction(saveRule(rule.id, { ...rule, enabled })); if (ok) router.refresh(); })}
                />
              </li>
            ))}
          </ul>
        )}
      </section>

      <section>
        <h2 className="section-label mb-2 px-1">Run history</h2>
        {runs.length === 0 ? (
          <p className="text-muted-foreground rounded-xl border border-dashed px-4 py-6 text-center text-[0.8125rem]">Nothing has run yet.</p>
        ) : (
          <ul className="panel divide-y">
            {runs.map((run) => {
              const status = RUN_STATUS[run.status];
              return (
                <li key={run.id} className="flex flex-wrap items-center gap-3 px-4 py-2.5">
                  <span className={cn("shrink-0 rounded-md px-1.5 py-0.5 text-[0.6875rem] font-medium", status.className)}>{status.label}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[0.8125rem]">{ruleName(run.rule_id)}: {run.result || run.summary}</span>
                    {run.error && <span className="text-destructive flex items-start gap-1 text-xs"><CircleAlert className="mt-0.5 size-3 shrink-0" /> {run.error}</span>}
                    {run.status === "retrying" && run.next_attempt_at && <span className="text-muted-foreground flex items-center gap-1 text-xs"><Clock className="size-3" /> Attempt {run.attempts} of 3 failed. Trying again soon.</span>}
                  </span>
                  <span className="text-muted-foreground shrink-0 text-xs"><TimeAgo date={run.created_at} /></span>
                  {canManage && ["failed", "retrying"].includes(run.status) && (
                    <Button size="sm" variant="ghost" disabled={pending} onClick={() => decide(run.id, "retry")}><RotateCcw /> Retry</Button>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {draft && <RuleDialog key={draft.id ?? draft.name ?? "new"} draft={draft} metrics={metrics} onClose={() => setDraft(null)} />}
    </div>
  );
}

function RuleDialog({ draft, metrics, onClose }: { draft: Draft; metrics: { id: string; label: string }[]; onClose: () => void }) {
  const router = useRouter();
  const [rule, setRule] = useState<Draft>(draft);
  const [pending, start] = useTransition();
  const [confirm, setConfirm] = useState(false);
  const set = <K extends keyof Draft>(key: K, value: Draft[K]) => setRule((r) => ({ ...r, [key]: value }));
  const trigger = TRIGGERS.find((t) => t.id === rule.trigger_type)!;
  const action = ACTIONS.find((a) => a.id === rule.action_type)!;
  const needs: readonly string[] = trigger.needs;
  return (
    <>
      <Dialog open onOpenChange={(open) => !open && onClose()}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-xl">
          <DialogHeader><DialogTitle>{rule.id ? "Edit rule" : "New rule"}</DialogTitle></DialogHeader>
          <form
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              start(async () => {
                const { id, ...fields } = rule;
                const { ok } = await toastAction(saveRule(id, fields), "Rule saved");
                if (ok) {
                  onClose();
                  router.refresh();
                }
              });
            }}
          >
            <Field label="Name" htmlFor="r-name"><Input id="r-name" value={rule.name} onChange={(e) => set("name", e.target.value)} required autoFocus /></Field>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="When" htmlFor="r-trigger" hint={trigger.hint || undefined}>
                <AppSelect id="r-trigger" value={rule.trigger_type} onChange={(v) => setRule((r) => ({ ...r, trigger_type: v as Draft["trigger_type"], conditions: {}, schedule: v === "schedule" ? r.schedule ?? "weekly" : null }))} options={TRIGGERS.map((t) => ({ value: t.id, label: t.label }))} />
              </Field>
              <Field label="Do this" htmlFor="r-action" hint={action.hint}>
                <AppSelect id="r-action" value={rule.action_type} onChange={(v) => setRule((r) => ({ ...r, action_type: v as Draft["action_type"], requires_approval: ACTIONS.find((a) => a.id === v)?.ai ? true : r.requires_approval }))} options={ACTIONS.map((a) => ({ value: a.id, label: a.label }))} />
              </Field>
            </div>
            {needs.includes("min_issues") && (
              <Field label="Only if at least this many issues" htmlFor="r-min"><Input id="r-min" type="number" min={1} max={100} value={rule.conditions.min_issues ?? ""} onChange={(e) => set("conditions", e.target.value ? { min_issues: Number(e.target.value) } : {})} placeholder="Any number" /></Field>
            )}
            {needs.includes("metric_id") && (
              <Field label="Metric" htmlFor="r-metric" hint="Set limits on a metric in Analytics.">
                <AppSelect id="r-metric" value={rule.conditions.metric_id ?? "any"} onChange={(v) => set("conditions", v === "any" ? {} : { metric_id: v })} options={[{ value: "any", label: "Any metric with limits" }, ...metrics.map((m) => ({ value: m.id, label: m.label }))]} />
              </Field>
            )}
            {needs.includes("schedule") && (
              <Field label="How often" htmlFor="r-schedule"><AppSelect id="r-schedule" value={rule.schedule ?? "weekly"} onChange={(v) => set("schedule", v as Draft["schedule"])} options={[{ value: "daily", label: "Daily" }, { value: "weekly", label: "Weekly" }, { value: "monthly", label: "Monthly" }]} /></Field>
            )}
            {rule.action_type === "create_task" && (
              <div className="grid gap-3 sm:grid-cols-[1fr_8rem]">
                <Field label="Task title" htmlFor="r-title"><Input id="r-title" value={rule.action_config.title ?? ""} onChange={(e) => set("action_config", { ...rule.action_config, title: e.target.value })} /></Field>
                <Field label="Priority" htmlFor="r-pri"><AppSelect id="r-pri" value={rule.action_config.priority ?? "medium"} onChange={(v) => set("action_config", { ...rule.action_config, priority: v })} options={["urgent", "high", "medium", "low"].map((p) => ({ value: p, label: p[0].toUpperCase() + p.slice(1) }))} /></Field>
              </div>
            )}
            {rule.action_type === "notify" && (
              <Field label="Message" htmlFor="r-msg"><Input id="r-msg" value={rule.action_config.message ?? ""} onChange={(e) => set("action_config", { ...rule.action_config, message: e.target.value })} /></Field>
            )}
            <label className="flex items-start justify-between gap-6 rounded-lg border p-3">
              <span>
                <span className="block text-[0.8125rem] font-medium">Ask me before it runs</span>
                <span className="text-muted-foreground block text-xs">{action.ai ? "Recommended: this action uses AI credits." : "It will wait in your approval list."}</span>
              </span>
              <Switch checked={rule.requires_approval} onCheckedChange={(v) => set("requires_approval", v)} />
            </label>
            <p className="bg-muted/60 rounded-lg px-3 py-2 text-[0.8125rem] leading-relaxed"><span className="text-muted-foreground block text-xs">What this rule will do</span>{describeRule(rule)}</p>
            <DialogFooter className="items-center sm:justify-between">
              {rule.id ? <Button type="button" variant="ghost" size="sm" onClick={() => setConfirm(true)}><Trash2 /> Delete</Button> : <span />}
              <Button type="submit" disabled={pending || !rule.name.trim()}>{pending ? "Saving…" : "Save rule"}</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
      {rule.id && (
        <ConfirmDialog
          open={confirm}
          onOpenChange={setConfirm}
          title={`Delete ${rule.name}?`}
          body="It stops immediately. Past runs are deleted with it."
          onConfirm={async () => {
            const { ok } = await toastAction(deleteRule(rule.id!));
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
