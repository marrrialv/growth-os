"use client";

import { Plus, Trash2, UserRound } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { AppSelect } from "@/components/ui/app-select";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { deletePersona, saveBrandProfile, savePersona } from "@/lib/actions/platform";
import type { BrandProfile, Persona } from "@/lib/domain";
import { ConfirmDialog, EmptyState, EvidenceBadge, Field, toastAction } from "./primitives";

const lines = (text: string) => text.split("\n").map((l) => l.trim()).filter(Boolean);

export function BrandClient({ brand, personas, canEdit }: { brand: BrandProfile | null; personas: Persona[]; canEdit: boolean }) {
  const router = useRouter();
  const [voice, setVoice] = useState(brand?.voice ?? "");
  const [toneDo, setToneDo] = useState((brand?.tone_do ?? []).join("\n"));
  const [toneDont, setToneDont] = useState((brand?.tone_dont ?? []).join("\n"));
  const [use, setUse] = useState((brand?.words_to_use ?? []).join("\n"));
  const [avoid, setAvoid] = useState((brand?.words_to_avoid ?? []).join("\n"));
  const [guidelines, setGuidelines] = useState(brand?.guidelines ?? "");
  const [pending, start] = useTransition();
  const [editing, setEditing] = useState<Persona | "new" | null>(null);

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <section className="panel p-5">
        <h2 className="text-sm font-medium">Brand voice</h2>
        <p className="text-muted-foreground mt-0.5 text-[0.8125rem] leading-relaxed">Marketing Studio, the Content Planner and Conversion Studio all write this way.</p>
        <form
          className="mt-4 space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            start(async () => {
              const { ok } = await toastAction(saveBrandProfile({ voice, tone_do: lines(toneDo), tone_dont: lines(toneDont), words_to_use: lines(use), words_to_avoid: lines(avoid), guidelines }), "Brand voice saved");
              if (ok) router.refresh();
            });
          }}
        >
          <fieldset disabled={!canEdit} className="space-y-3">
            <Field label="How does your brand sound?" htmlFor="b-voice"><Textarea id="b-voice" rows={3} value={voice} onChange={(e) => setVoice(e.target.value)} placeholder="e.g. Warm and direct, like a friend who knows the subject." /></Field>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Always" htmlFor="b-do" hint="One per line."><Textarea id="b-do" rows={3} value={toneDo} onChange={(e) => setToneDo(e.target.value)} /></Field>
              <Field label="Never" htmlFor="b-dont" hint="One per line."><Textarea id="b-dont" rows={3} value={toneDont} onChange={(e) => setToneDont(e.target.value)} /></Field>
              <Field label="Words we use" htmlFor="b-use" hint="One per line."><Textarea id="b-use" rows={3} value={use} onChange={(e) => setUse(e.target.value)} /></Field>
              <Field label="Words we avoid" htmlFor="b-avoid" hint="One per line."><Textarea id="b-avoid" rows={3} value={avoid} onChange={(e) => setAvoid(e.target.value)} /></Field>
            </div>
            <Field label="Other guidelines" htmlFor="b-guide"><Textarea id="b-guide" rows={4} value={guidelines} onChange={(e) => setGuidelines(e.target.value)} placeholder="Formatting, claims you can't make, legal notes…" /></Field>
            <Button type="submit" disabled={pending}>{pending ? "Saving…" : "Save"}</Button>
          </fieldset>
        </form>
      </section>

      <section className="min-w-0">
        <div className="mb-3 flex items-center justify-between gap-3">
          <h2 className="text-sm font-medium">Personas</h2>
          {canEdit && <Button size="sm" variant="outline" onClick={() => setEditing("new")}><Plus /> Add persona</Button>}
        </div>
        {personas.length === 0 ? (
          <EmptyState icon={UserRound} title="No personas yet" body="Describe who you're trying to reach. Mark each as a hypothesis until you've talked to real customers." />
        ) : (
          <ul className="space-y-2.5">
            {personas.map((p) => (
              <li key={p.id}>
                <button onClick={() => setEditing(p)} className="panel hover:border-primary w-full p-4 text-left transition-colors">
                  <span className="flex items-center justify-between gap-2"><span className="text-sm font-medium">{p.name}</span><EvidenceBadge level={p.evidence === "estimate" ? "assumption" : p.evidence} /></span>
                  {p.description && <span className="mt-1 block text-[0.8125rem] leading-relaxed">{p.description}</span>}
                  {p.where_they_are && <span className="text-muted-foreground mt-1 block text-xs">Found at: {p.where_they_are}</span>}
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <PersonaDialog key={editing === "new" ? "new" : editing?.id ?? "closed"} persona={editing} canEdit={canEdit} onClose={() => setEditing(null)} />
    </div>
  );
}

function PersonaDialog({ persona, canEdit, onClose }: { persona: Persona | "new" | null; canEdit: boolean; onClose: () => void }) {
  const router = useRouter();
  const p = persona && persona !== "new" ? persona : null;
  const [form, setForm] = useState({ name: p?.name ?? "", description: p?.description ?? "", goals: p?.goals ?? "", frustrations: p?.frustrations ?? "", where_they_are: p?.where_they_are ?? "", evidence: p?.evidence ?? "hypothesis" });
  const set = (key: keyof typeof form, value: string) => setForm((f) => ({ ...f, [key]: value }));
  const [pending, start] = useTransition();
  const [confirm, setConfirm] = useState(false);
  return (
    <>
      <Dialog open={Boolean(persona)} onOpenChange={(open) => !open && onClose()}>
        <DialogContent>
          <DialogHeader><DialogTitle>{p ? p.name : "New persona"}</DialogTitle></DialogHeader>
          <form
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              start(async () => {
                const { ok } = await toastAction(savePersona(p?.id ?? null, form), "Saved");
                if (ok) {
                  onClose();
                  router.refresh();
                }
              });
            }}
          >
            <fieldset disabled={!canEdit} className="space-y-3">
              <Field label="Name" htmlFor="p-name"><Input id="p-name" value={form.name} onChange={(e) => set("name", e.target.value)} placeholder="e.g. First-time founder" required /></Field>
              <Field label="Who they are" htmlFor="p-desc"><Textarea id="p-desc" rows={2} value={form.description} onChange={(e) => set("description", e.target.value)} /></Field>
              <Field label="What they want" htmlFor="p-goals"><Textarea id="p-goals" rows={2} value={form.goals} onChange={(e) => set("goals", e.target.value)} /></Field>
              <Field label="What frustrates them" htmlFor="p-frus"><Textarea id="p-frus" rows={2} value={form.frustrations} onChange={(e) => set("frustrations", e.target.value)} /></Field>
              <Field label="Where to find them" htmlFor="p-where"><Input id="p-where" value={form.where_they_are} onChange={(e) => set("where_they_are", e.target.value)} /></Field>
              <Field label="Based on" htmlFor="p-ev" hint="AI treats this persona with the confidence you set here.">
                <AppSelect id="p-ev" value={form.evidence} onChange={(v) => set("evidence", v)} options={[{ value: "hypothesis", label: "My best guess" }, { value: "reported", label: "What customers told me" }, { value: "verified", label: "Real customer data" }]} />
              </Field>
            </fieldset>
            {canEdit && (
              <DialogFooter className="items-center sm:justify-between">
                {p ? <Button type="button" variant="ghost" size="sm" onClick={() => setConfirm(true)}><Trash2 /> Delete</Button> : <span />}
                <Button type="submit" disabled={pending || !form.name.trim()}>{pending ? "Saving…" : "Save"}</Button>
              </DialogFooter>
            )}
          </form>
        </DialogContent>
      </Dialog>
      {p && (
        <ConfirmDialog
          open={confirm}
          onOpenChange={setConfirm}
          title={`Delete ${p.name}?`}
          body="Campaigns that used this persona keep their content."
          onConfirm={async () => {
            const { ok } = await toastAction(deletePersona(p.id));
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
