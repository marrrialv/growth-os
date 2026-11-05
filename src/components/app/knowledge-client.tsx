"use client";

import { BookOpenCheck, Check, Gavel, History, Plus, RotateCcw, Trash2, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import { AppSelect } from "@/components/ui/app-select";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { addKnowledge, createDecision, deleteKnowledge, updateDecision, updateKnowledge } from "@/lib/actions/knowledge";
import { KNOWLEDGE_CATEGORIES, type Decision, type KnowledgeItem } from "@/lib/domain";
import { cn, formatDate } from "@/lib/utils";
import { ConfirmDialog, EmptyState, Field, TimeAgo, toastAction } from "./primitives";

export type KnowledgeView = KnowledgeItem & { stale: boolean };

const EVIDENCE_STYLE: Record<KnowledgeItem["evidence"], { label: string; className: string; tip: string }> = {
  verified: { label: "Verified", className: "bg-forest-soft text-forest-ink", tip: "Checked directly against a page or a real number" },
  observed: { label: "Observed", className: "bg-forest-soft text-forest-ink", tip: "Seen on a public source, as of the date shown" },
  reported: { label: "You told us", className: "bg-slate-soft text-slate-ink", tip: "Provided by your team and not independently checked" },
  estimate: { label: "Estimate", className: "bg-amber-soft text-amber-ink", tip: "A best guess, not a measured number" },
  hypothesis: { label: "Hypothesis", className: "bg-clay-soft text-clay-ink", tip: "An idea to test, not a known fact" },
  recommendation: { label: "Recommendation", className: "bg-muted text-muted-foreground", tip: "Advice, rather than a fact about the business" },
};

export function KnowledgeClient({ items, decisions, tab, canEdit }: { items: KnowledgeView[]; decisions: Decision[]; tab: "facts" | "decisions"; canEdit: boolean }) {
  const [adding, setAdding] = useState(false);
  const [decisionOpen, setDecisionOpen] = useState(false);
  const [category, setCategory] = useState("all");
  const [showArchived, setShowArchived] = useState(false);

  const active = items.filter((i) => i.status === "active");
  const covered = new Set(active.map((i) => i.category));
  const gaps = KNOWLEDGE_CATEGORIES.filter((c) => c.id !== "other" && !covered.has(c.id));
  const stale = active.filter((i) => i.stale);
  const visible = useMemo(
    () => items.filter((i) => (showArchived ? i.status !== "active" : i.status === "active")).filter((i) => category === "all" || i.category === category),
    [items, category, showArchived],
  );
  const grouped = KNOWLEDGE_CATEGORIES.map((c) => ({ ...c, rows: visible.filter((i) => i.category === c.id) })).filter((c) => c.rows.length);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-2">
        <nav className="bg-muted flex rounded-lg p-0.5" aria-label="Sections">
          {([["facts", "What we know"], ["decisions", "Decisions"]] as const).map(([id, text]) => (
            <Link key={id} href={`/app/knowledge?tab=${id}`} aria-current={tab === id ? "page" : undefined} className={cn("rounded-md px-2.5 py-1 text-[0.8125rem] transition-colors", tab === id ? "bg-card shadow-sm" : "text-muted-foreground hover:text-foreground")}>{text}</Link>
          ))}
        </nav>
        {tab === "facts" && (
          <>
            <div className="w-52"><AppSelect aria-label="Filter by category" value={category} onChange={setCategory} options={[{ value: "all", label: "All categories" }, ...KNOWLEDGE_CATEGORIES.map((c) => ({ value: c.id, label: c.label }))]} /></div>
            <Button size="sm" variant="ghost" onClick={() => setShowArchived((v) => !v)} aria-pressed={showArchived}><History /> {showArchived ? "Current facts" : "Outdated and rejected"}</Button>
          </>
        )}
        {canEdit && (
          <Button className="ml-auto" onClick={() => (tab === "facts" ? setAdding(true) : setDecisionOpen(true))}><Plus /> {tab === "facts" ? "Add a fact" : "Record a decision"}</Button>
        )}
      </div>

      {tab === "facts" ? (
        <>
          {!showArchived && (
            <div className="grid gap-px overflow-hidden rounded-xl border bg-border sm:grid-cols-3">
              <div className="bg-card p-4">
                <p className="text-muted-foreground text-xs">Known facts</p>
                <p className="mt-1 text-[1.375rem] font-medium tabular-nums">{active.length}</p>
                <p className="text-muted-foreground text-xs">{active.filter((i) => i.evidence === "verified" || i.evidence === "observed").length} checked against a source</p>
              </div>
              <div className="bg-card p-4">
                <p className="text-muted-foreground text-xs">May be out of date</p>
                <p className="mt-1 text-[1.375rem] font-medium tabular-nums">{stale.length}</p>
                <p className="text-muted-foreground text-xs">Not confirmed in 90 days</p>
              </div>
              <div className="bg-card p-4">
                <p className="text-muted-foreground text-xs">Still unknown</p>
                <p className="mt-1 text-[1.375rem] font-medium tabular-nums">{gaps.length}</p>
                <p className="text-muted-foreground line-clamp-2 text-xs">{gaps.length ? gaps.slice(0, 4).map((g) => g.label).join(", ") : "Every area has something"}</p>
              </div>
            </div>
          )}
          {grouped.length === 0 ? (
            <EmptyState icon={BookOpenCheck} title={showArchived ? "Nothing archived" : "Nothing here yet"} body="Facts arrive from your profile, website audits, competitor checks, documents, imported numbers and what you add here." action={canEdit && !showArchived ? <Button onClick={() => setAdding(true)}><Plus /> Add a fact</Button> : undefined} />
          ) : (
            grouped.map((group) => (
              <section key={group.id}>
                <h2 className="section-label mb-1.5 px-1">{group.label}</h2>
                <ul className="panel divide-y">
                  {group.rows.map((item) => <Fact key={item.id} item={item} canEdit={canEdit} />)}
                </ul>
              </section>
            ))
          )}
        </>
      ) : decisions.length === 0 ? (
        <EmptyState icon={Gavel} title="No decisions recorded yet" body="Write down what you've decided and why. The Strategist then respects those choices instead of reopening them." action={canEdit ? <Button onClick={() => setDecisionOpen(true)}><Plus /> Record a decision</Button> : undefined} />
      ) : (
        <ul className="panel divide-y">
          {decisions.map((d) => <DecisionRow key={d.id} decision={d} canEdit={canEdit} />)}
        </ul>
      )}

      <AddFactDialog open={adding} onOpenChange={setAdding} />
      <DecisionDialog open={decisionOpen} onOpenChange={setDecisionOpen} />
    </div>
  );
}

function Fact({ item, canEdit }: { item: KnowledgeView; canEdit: boolean }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [editing, setEditing] = useState(false);
  const [statement, setStatement] = useState(item.statement);
  const [confirm, setConfirm] = useState(false);
  const style = EVIDENCE_STYLE[item.evidence] ?? EVIDENCE_STYLE.reported;
  const act = (patch: unknown, message?: string) =>
    start(async () => {
      const { ok } = await toastAction(updateKnowledge(item.id, patch), message);
      if (ok) {
        setEditing(false);
        router.refresh();
      }
    });
  return (
    <li className="group grid gap-2 px-4 py-3 sm:grid-cols-[6.75rem_minmax(0,1fr)_auto] sm:gap-3">
      <div>
        <span title={style.tip} className={cn("inline-flex rounded-md px-1.5 py-0.5 text-[0.6875rem] leading-4 font-medium", style.className)}>{style.label}</span>
      </div>
      <div className="min-w-0 text-[0.8125rem] leading-relaxed">
        {editing ? (
          <div className="space-y-2">
            <Textarea aria-label="Edit this fact" rows={3} value={statement} onChange={(e) => setStatement(e.target.value)} />
            <div className="flex gap-1.5">
              <Button size="sm" disabled={pending} onClick={() => act({ statement, evidence: "reported" }, "Updated. It's now marked as something you told us.")}>Save</Button>
              <Button size="sm" variant="ghost" onClick={() => setEditing(false)}>Cancel</Button>
            </div>
          </div>
        ) : (
          <p className="break-words">{item.statement}</p>
        )}
        <p className="text-muted-foreground mt-0.5 text-xs">
          {item.source_label || item.source_type}
          {item.source_ref ? <> · <span className="break-all">{item.source_ref}</span></> : null}
          {" · "}<TimeAgo date={item.observed_at} />
          {" · "}{item.confidence} confidence
          {item.stale && item.status === "active" && <span className="text-amber-ink"> · may be out of date</span>}
        </p>
      </div>
      {canEdit && (
        <div className="flex items-start gap-1 opacity-100 transition-opacity sm:opacity-0 sm:group-focus-within:opacity-100 sm:group-hover:opacity-100">
          {item.status === "active" ? (
            <>
              <Button size="sm" variant="ghost" disabled={pending} onClick={() => act({ reconfirm: true }, "Marked as still true")} title="Still true"><Check /><span className="sr-only">Still true</span></Button>
              <Button size="sm" variant="ghost" onClick={() => setEditing(true)}>Edit</Button>
              <Button size="sm" variant="ghost" disabled={pending} onClick={() => act({ status: "outdated" }, "Marked as out of date. AI won't rely on it.")}>Outdated</Button>
              <Button size="sm" variant="ghost" disabled={pending} onClick={() => act({ status: "rejected" }, "Rejected. It won't come back.")} title="This is wrong"><X /><span className="sr-only">This is wrong</span></Button>
            </>
          ) : (
            <>
              <Button size="sm" variant="ghost" disabled={pending} onClick={() => act({ reconfirm: true }, "Restored")}><RotateCcw /> Restore</Button>
              <Button size="sm" variant="ghost" onClick={() => setConfirm(true)} aria-label="Delete"><Trash2 /></Button>
            </>
          )}
        </div>
      )}
      <ConfirmDialog
        open={confirm}
        onOpenChange={setConfirm}
        title="Delete this fact?"
        body="If its source is read again, it may come back."
        onConfirm={async () => {
          const { ok } = await toastAction(deleteKnowledge(item.id));
          if (ok) router.refresh();
        }}
      />
    </li>
  );
}

function AddFactDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const router = useRouter();
  const [statement, setStatement] = useState("");
  const [category, setCategory] = useState("audience");
  const [evidence, setEvidence] = useState("reported");
  const [confidence, setConfidence] = useState("medium");
  const [source, setSource] = useState("");
  const [pending, start] = useTransition();
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader><DialogTitle>Add something you know</DialogTitle></DialogHeader>
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            start(async () => {
              const { ok } = await toastAction(addKnowledge({ statement, category, evidence, confidence, source_label: source || "You" }), "Saved");
              if (ok) {
                setStatement("");
                setSource("");
                onOpenChange(false);
                router.refresh();
              }
            });
          }}
        >
          <Field label="What's true?" htmlFor="fact-text"><Textarea id="fact-text" rows={3} value={statement} onChange={(e) => setStatement(e.target.value)} placeholder="e.g. Most of our customers find us through referrals." required autoFocus /></Field>
          <div className="grid gap-3 sm:grid-cols-3">
            <Field label="About" htmlFor="fact-cat"><AppSelect id="fact-cat" value={category} onChange={setCategory} options={KNOWLEDGE_CATEGORIES.map((c) => ({ value: c.id, label: c.label }))} /></Field>
            <Field label="How sure are you?" htmlFor="fact-ev"><AppSelect id="fact-ev" value={evidence} onChange={setEvidence} options={[{ value: "reported", label: "I know this" }, { value: "verified", label: "I checked the data" }, { value: "estimate", label: "Rough estimate" }, { value: "hypothesis", label: "Just a theory" }]} /></Field>
            <Field label="Confidence" htmlFor="fact-conf"><AppSelect id="fact-conf" value={confidence} onChange={setConfidence} options={["high", "medium", "low"].map((v) => ({ value: v, label: v[0].toUpperCase() + v.slice(1) }))} /></Field>
          </div>
          <Field label="Source" htmlFor="fact-source" hint="Optional. Where this comes from, such as a report or a customer call."><Input id="fact-source" value={source} onChange={(e) => setSource(e.target.value)} /></Field>
          <DialogFooter><Button type="submit" disabled={pending || !statement.trim()}>{pending ? "Saving…" : "Save"}</Button></DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function DecisionDialog({ open, onOpenChange, threadId, initialTitle = "" }: { open: boolean; onOpenChange: (open: boolean) => void; threadId?: string | null; initialTitle?: string }) {
  const router = useRouter();
  const [title, setTitle] = useState(initialTitle);
  const [decision, setDecision] = useState("");
  const [rationale, setRationale] = useState("");
  const [revisit, setRevisit] = useState("");
  const [pending, start] = useTransition();
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader><DialogTitle>Record a decision</DialogTitle></DialogHeader>
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            start(async () => {
              const { ok } = await toastAction(createDecision({ title, decision, rationale, revisit_on: revisit || null, thread_id: threadId ?? null }), "Decision saved. The Strategist will take it into account.");
              if (ok) {
                setTitle("");
                setDecision("");
                setRationale("");
                setRevisit("");
                onOpenChange(false);
                router.refresh();
              }
            });
          }}
        >
          <Field label="What was decided?" htmlFor="d-title"><Input id="d-title" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Focus on LinkedIn, pause Instagram" required autoFocus /></Field>
          <Field label="Details" htmlFor="d-body"><Textarea id="d-body" rows={2} value={decision} onChange={(e) => setDecision(e.target.value)} /></Field>
          <Field label="Why?" htmlFor="d-why"><Textarea id="d-why" rows={2} value={rationale} onChange={(e) => setRationale(e.target.value)} /></Field>
          <Field label="Revisit on" htmlFor="d-date" hint="Optional."><Input id="d-date" type="date" value={revisit} onChange={(e) => setRevisit(e.target.value)} /></Field>
          <DialogFooter><Button type="submit" disabled={pending || !title.trim()}>{pending ? "Saving…" : "Save decision"}</Button></DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function DecisionRow({ decision, canEdit }: { decision: Decision; canEdit: boolean }) {
  const router = useRouter();
  return (
    <li className="px-4 py-3">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <p className={cn("text-[0.8125rem] font-medium", decision.status === "reversed" && "text-muted-foreground line-through")}>{decision.title}</p>
          {decision.decision && <p className="mt-0.5 text-[0.8125rem] leading-relaxed">{decision.decision}</p>}
          {decision.rationale && <p className="text-muted-foreground mt-0.5 text-xs leading-relaxed">Why: {decision.rationale}</p>}
          <p className="text-muted-foreground mt-1 text-xs">
            {formatDate(decision.created_at)}
            {decision.revisit_on ? ` · Revisit ${formatDate(decision.revisit_on)}` : ""}
            {decision.thread_id && <> · <Link className="underline underline-offset-2" href={`/app/strategist?thread=${decision.thread_id}`}>From a conversation</Link></>}
          </p>
        </div>
        <div className="w-32 shrink-0">
          <AppSelect
            aria-label="Decision status"
            value={decision.status}
            disabled={!canEdit}
            options={[{ value: "active", label: "Active" }, { value: "revisit", label: "Revisit" }, { value: "reversed", label: "Reversed" }]}
            onChange={async (status) => {
              const { ok } = await toastAction(updateDecision(decision.id, { status }));
              if (ok) router.refresh();
            }}
          />
        </div>
      </div>
    </li>
  );
}
