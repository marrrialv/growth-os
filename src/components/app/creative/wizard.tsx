"use client";

import { AnimatePresence, motion } from "motion/react";
import { ArrowLeft, ArrowRight, Building2, Check, ImagePlus, Lightbulb, Palette, RefreshCw, Sparkles, Wand2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { AppSelect } from "@/components/ui/app-select";
import { Textarea } from "@/components/ui/textarea";
import { chooseConcept, createCreativeProject } from "@/lib/actions/creative";
import { useWorkflow } from "@/lib/ai/client";
import { FORMAT_LIST, FORMATS } from "@/lib/creative/formats";
import { FORMAT_IDEAS } from "@/lib/creative/ideas";
import { OBJECTIVES, THEMES, type AssetKind, type BrandKit, type Concept, type FormatId, type ObjectiveId } from "@/lib/creative/types";
import { cn } from "@/lib/utils";
import { ErrorNote, Field, PreviewBanner, WorkflowProgress } from "../primitives";
import { BrandKitDialog } from "./brand-kit";
import { AssetImage, uploadAsset, type ClientAsset } from "./shared";

export type CompetitorNote = { id: string; name: string; date: string; lines: string[] };

type Method = "business" | "inspiration" | "idea";

const METHODS: { id: Method; title: string; body: string; icon: typeof Building2 }[] = [
  { id: "business", title: "Start with my business", body: "Use what Growth OS knows: your product, audience, positioning and brand.", icon: Building2 },
  { id: "inspiration", title: "Upload inspiration", body: "Show posts you like. Growth OS takes the style and structure, never the content.", icon: Palette },
  { id: "idea", title: "Describe an idea", body: "Write what you want to say, with links, screenshots and product details.", icon: Lightbulb },
];

export function CreativeWizard({
  business,
  kits: initialKits,
  assets: initialAssets,
  campaigns,
  competitors,
  prefill,
}: {
  business: { name: string; offer: string; audience: string; website: string };
  kits: BrandKit[];
  assets: ClientAsset[];
  campaigns: { id: string; name: string; objective: string }[];
  competitors: CompetitorNote[];
  prefill: { recommendation: { id: string; title: string; what: string } | null; ideaId: string; campaignId: string | null; template: { id: string; name: string; format: string; theme: string } | null };
}) {
  const router = useRouter();
  const [step, setStep] = useState(prefill.recommendation || prefill.ideaId || prefill.template ? 1 : 0);
  const [method, setMethod] = useState<Method>(prefill.recommendation || prefill.ideaId ? "idea" : "business");
  const [assets, setAssets] = useState(initialAssets);
  const [kits] = useState(initialKits);
  const [kitDialog, setKitDialog] = useState(false);
  const [form, setForm] = useState({
    idea: prefill.recommendation ? `${prefill.recommendation.title}. ${prefill.recommendation.what}` : "",
    productDetails: "",
    urls: "",
    screenshotIds: [] as string[],
    inspirationIds: [] as string[],
    formatIdeaId: prefill.ideaId,
    competitorIds: [] as string[],
    objective: "product_awareness" as ObjectiveId,
    format: (prefill.template?.format as FormatId) ?? ("ig_portrait" as FormatId),
    brandKitId: initialKits.find((k) => k.is_default)?.id ?? initialKits[0]?.id ?? null,
    slideCount: 0,
    campaignId: prefill.campaignId,
    name: prefill.recommendation?.title.slice(0, 120) ?? "",
  });
  const set = <K extends keyof typeof form>(key: K, value: (typeof form)[K]) => setForm((f) => ({ ...f, [key]: value }));
  const [projectId, setProjectId] = useState<string | null>(null);
  const [concepts, setConcepts] = useState<Concept[]>([]);
  const [chosen, setChosen] = useState<number | null>(null);
  const [conceptsFallback, setConceptsFallback] = useState(false);
  const [creating, setCreating] = useState(false);
  const style = useWorkflow("creative_style");
  const conceptRun = useWorkflow("creative_concepts");
  const slideRun = useWorkflow("creative_slides");

  const screenshots = assets.filter((a) => a.kind === "screenshot");
  const inspirations = assets.filter((a) => a.kind === "inspiration");
  const f = FORMATS[form.format];

  const toggle = (key: "screenshotIds" | "inspirationIds" | "competitorIds", id: string, max: number) => {
    const list = form[key];
    if (list.includes(id)) set(key, list.filter((x) => x !== id));
    else if (list.length < max) set(key, [...list, id]);
    else toast.error(`You can pick up to ${max}.`);
  };

  const detailsReady = method === "inspiration" ? form.inspirationIds.length > 0 : method === "idea" ? form.idea.trim().length > 5 : true;

  const createAndPlan = async () => {
    setCreating(true);
    const urls = form.urls.split(/[\s,]+/).map((u) => u.trim()).filter(Boolean).map((u) => (/^https?:\/\//.test(u) ? u : `https://${u}`)).slice(0, 5);
    const competitorNotes = competitors.filter((c) => form.competitorIds.includes(c.id)).map((c) => `${c.name}${c.date ? ` (analyzed ${c.date})` : ""}:\n${c.lines.map((l) => `- ${l}`).join("\n")}`).join("\n\n");
    let id = projectId;
    if (!id) {
      const name = form.name.trim() || (method === "idea" ? form.idea.trim().slice(0, 60) : `${business.name} carousel`);
      const result = await createCreativeProject({
        name,
        source: prefill.recommendation ? "recommendation" : form.formatIdeaId && method !== "inspiration" ? "format" : method,
        objective: form.objective,
        format: form.format,
        brandKitId: form.brandKitId,
        campaignId: form.campaignId,
        recommendationId: prefill.recommendation?.id ?? null,
        brief: { idea: form.idea, productDetails: form.productDetails, urls, screenshotIds: form.screenshotIds, inspirationIds: form.inspirationIds, formatIdeaId: form.formatIdeaId, slideCount: form.slideCount || null, competitorNotes, templateId: prefill.template?.id ?? null },
      });
      if (!result.ok) {
        setCreating(false);
        return toast.error(result.error);
      }
      id = result.data.id;
      setProjectId(id);
    }
    // References are described first, so concepts can follow their style.
    for (const ref of inspirations.filter((a) => form.inspirationIds.includes(a.id) && (!a.analysis || a.analysis.is_fallback))) {
      const r = await style.run({ assetId: ref.id });
      if (r) setAssets((list) => list.map((a) => (a.id === ref.id ? { ...a, analysis: r.output as ClientAsset["analysis"] } : a)));
    }
    setStep(3);
    setCreating(false);
    const run = await conceptRun.run({ projectId: id });
    if (run) {
      setConcepts((run.output as { concepts: Concept[] }).concepts);
      setConceptsFallback(run.isFallback);
      setChosen(null);
    }
  };

  const generate = async () => {
    if (chosen == null || !projectId) return;
    const saved = await chooseConcept(projectId, chosen);
    if (!saved.ok) return toast.error(saved.error);
    const run = await slideRun.run({ projectId, conceptIndex: chosen, slideCount: form.slideCount });
    if (run) router.push(`/app/creative/${projectId}`);
  };

  const steps = ["Start", "Details", "Setup", "Concepts"];

  return (
    <div className="mx-auto max-w-4xl">
      <ol className="mb-6 flex items-center gap-2" aria-label="Steps">
        {steps.map((s, i) => (
          <li key={s} className="flex items-center gap-2">
            <span className={cn("flex size-6 items-center justify-center rounded-full font-mono text-[0.6875rem]", i < step ? "bg-primary text-primary-foreground" : i === step ? "ring-primary ring-2" : "bg-muted text-muted-foreground")}>{i < step ? <Check className="size-3" /> : i + 1}</span>
            <span className={cn("text-[0.8125rem]", i !== step && "text-muted-foreground")}>{s}</span>
            {i < steps.length - 1 && <span className="bg-border h-px w-6 sm:w-10" />}
          </li>
        ))}
      </ol>

      {(prefill.recommendation || prefill.template) && (
        <div className="bg-forest-soft text-forest-ink mb-4 rounded-lg px-3.5 py-2.5 text-[0.8125rem]">
          {prefill.recommendation && <>From your recommendation <strong className="font-medium">{prefill.recommendation.title}</strong>.</>}
          {prefill.template && <> Following your template <strong className="font-medium">{prefill.template.name}</strong> ({THEMES.find((t) => t.id === prefill.template!.theme)?.label}).</>}
        </div>
      )}

      <AnimatePresence mode="wait">
        <motion.div key={step} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.18 }}>
          {step === 0 && (
            <div className="grid gap-3 sm:grid-cols-3">
              {METHODS.map((m) => (
                <button key={m.id} onClick={() => { setMethod(m.id); setStep(1); }} className={cn("panel group hover:border-primary/60 flex flex-col items-start p-5 text-left transition-colors", method === m.id && "border-primary/60")}>
                  <span className="bg-primary/15 text-primary flex size-9 items-center justify-center rounded-xl"><m.icon className="size-4" /></span>
                  <span className="font-display mt-4 text-base font-semibold tracking-tight">{m.title}</span>
                  <span className="text-muted-foreground mt-1 text-[0.8125rem] leading-relaxed">{m.body}</span>
                  <span className="text-primary mt-4 flex items-center gap-1 text-xs font-medium opacity-0 transition-opacity group-hover:opacity-100">Choose <ArrowRight className="size-3" /></span>
                </button>
              ))}
            </div>
          )}

          {step === 1 && (
            <div className="space-y-6">
              {method === "business" && (
                <div className="panel p-4 text-[0.8125rem]">
                  <p className="font-medium">{business.name}</p>
                  <p className="text-muted-foreground mt-1">{business.offer || "No product description yet."} {business.audience && <>For {business.audience}.</>}</p>
                  <p className="text-muted-foreground mt-2 text-xs">From your business profile, brand voice, knowledge, goals and latest audit. Update them in Business Intelligence and Brand.</p>
                </div>
              )}
              {method === "inspiration" && (
                <AssetPicker
                  title="Reference posts"
                  hint="Screenshots of carousels or slides you like, up to 6. They're analyzed for style only. They're never shown on your slides, and any claims in them are treated as someone else's."
                  kind="inspiration"
                  items={inspirations}
                  selected={form.inspirationIds}
                  onToggle={(id) => toggle("inspirationIds", id, 6)}
                  onUploaded={(a) => { setAssets((l) => [a, ...l]); toggle("inspirationIds", a.id, 6); }}
                />
              )}
              {(method === "idea" || method === "inspiration") && (
                <Field label={method === "idea" ? "What do you want to say?" : "What's this carousel about? (optional)"} htmlFor="idea">
                  <Textarea id="idea" value={form.idea} onChange={(e) => set("idea", e.target.value)} maxLength={3000} className="min-h-24" placeholder="e.g. Show freelancers that most late payments come from forgotten invoices, and how automatic reminders fix it." />
                </Field>
              )}
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Product details (optional)" htmlFor="details" hint="True facts only: features, prices, who it's for. Growth OS won't add any it can't find.">
                  <Textarea id="details" value={form.productDetails} onChange={(e) => set("productDetails", e.target.value)} maxLength={4000} className="min-h-20" />
                </Field>
                <Field label="Links (optional)" htmlFor="urls" hint="Pages to mention, separated by spaces. Up to 5.">
                  <Textarea id="urls" value={form.urls} onChange={(e) => set("urls", e.target.value)} className="min-h-20" placeholder={business.website || "yourproduct.com/features"} />
                </Field>
              </div>
              <AssetPicker
                title="Your product screenshots (optional)"
                hint="Real screens from your product, up to 6. Only these are ever shown as your product: Growth OS never draws or invents an interface."
                kind="screenshot"
                items={screenshots}
                selected={form.screenshotIds}
                onToggle={(id) => toggle("screenshotIds", id, 6)}
                onUploaded={(a) => { setAssets((l) => [a, ...l]); toggle("screenshotIds", a.id, 6); }}
              />
              <Field label="Start from a format (optional)">
                <AppSelect value={form.formatIdeaId || "none"} onChange={(v) => set("formatIdeaId", v === "none" ? "" : v)} aria-label="Format" options={[{ value: "none", label: "Let Growth OS choose" }, ...FORMAT_IDEAS.map((i) => ({ value: i.id, label: i.name }))]} />
              </Field>
              {competitors.length > 0 && (
                <div className="space-y-2">
                  <p className="text-[0.8125rem] font-medium">Competitor context (optional)</p>
                  <p className="text-muted-foreground text-xs">Findings from Competitor Intelligence, with their dates. They help you stand apart, and are never described as your features.</p>
                  <div className="flex flex-wrap gap-2">
                    {competitors.map((c) => (
                      <button key={c.id} type="button" onClick={() => toggle("competitorIds", c.id, 3)} aria-pressed={form.competitorIds.includes(c.id)} className={cn("rounded-lg border px-2.5 py-1.5 text-left text-xs", form.competitorIds.includes(c.id) && "border-primary bg-primary/10")}>
                        <span className="font-medium">{c.name}</span>{c.date && <span className="text-muted-foreground"> · {c.date}</span>}
                      </button>
                    ))}
                  </div>
                </div>
              )}
              <Nav onBack={() => setStep(0)} onNext={() => setStep(2)} nextDisabled={!detailsReady} nextLabel="Next: setup" />
            </div>
          )}

          {step === 2 && (
            <div className="space-y-6">
              <div className="space-y-2">
                <p className="text-[0.8125rem] font-medium">Objective</p>
                <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                  {OBJECTIVES.map((o) => (
                    <button key={o.id} type="button" onClick={() => set("objective", o.id)} aria-pressed={form.objective === o.id} className={cn("rounded-lg border px-3 py-2 text-left transition-colors", form.objective === o.id ? "border-primary bg-primary/10" : "hover:bg-muted/50")}>
                      <span className="block text-[0.8125rem] font-medium">{o.label}</span>
                      <span className="text-muted-foreground block text-xs leading-snug">{o.hint}</span>
                    </button>
                  ))}
                </div>
              </div>
              <div className="space-y-2">
                <p className="text-[0.8125rem] font-medium">Platform</p>
                <div className="grid gap-2 sm:grid-cols-3">
                  {FORMAT_LIST.map((fmt) => (
                    <button key={fmt.id} type="button" onClick={() => set("format", fmt.id)} aria-pressed={form.format === fmt.id} disabled={Boolean(prefill.template)} className={cn("flex items-center gap-3 rounded-lg border px-3 py-2.5 text-left transition-colors disabled:opacity-60", form.format === fmt.id ? "border-primary bg-primary/10" : "hover:bg-muted/50")}>
                      <span className="border-foreground/40 shrink-0 rounded-[3px] border-2" style={{ width: 22, height: (22 * fmt.height) / fmt.width }} />
                      <span>
                        <span className="block text-[0.8125rem] font-medium">{fmt.short}</span>
                        <span className="text-muted-foreground block font-mono text-[0.6875rem]">{fmt.width}×{fmt.height}</span>
                      </span>
                    </button>
                  ))}
                </div>
              </div>
              <div className="grid gap-4 sm:grid-cols-3">
                <Field label="Brand kit">
                  {kits.length ? (
                    <AppSelect value={form.brandKitId ?? ""} onChange={(v) => set("brandKitId", v)} aria-label="Brand kit" options={kits.map((k) => ({ value: k.id, label: k.name + (k.is_default ? " (default)" : "") }))} />
                  ) : (
                    <Button type="button" variant="outline" className="w-full" onClick={() => setKitDialog(true)}><Palette /> Create a brand kit</Button>
                  )}
                </Field>
                <Field label="Slides" hint={`${FORMATS[form.format].short} allows up to ${f.maxSlides}.`}>
                  <AppSelect value={String(form.slideCount)} onChange={(v) => set("slideCount", Number(v))} aria-label="Number of slides" options={[{ value: "0", label: "Let Growth OS recommend" }, ...Array.from({ length: Math.min(12, f.maxSlides) - 2 }, (_, i) => ({ value: String(i + 3), label: `${i + 3} slides` }))]} />
                </Field>
                <Field label="Campaign (optional)">
                  <AppSelect value={form.campaignId ?? "none"} onChange={(v) => set("campaignId", v === "none" ? null : v)} aria-label="Campaign" options={[{ value: "none", label: "No campaign" }, ...campaigns.map((c) => ({ value: c.id, label: c.name }))]} />
                </Field>
              </div>
              {!kits.length && <p className="text-muted-foreground text-xs">Without a brand kit, slides use the Growth OS default colors. You can change everything in the editor.</p>}
              <Field label="Project name (optional)" htmlFor="name">
                <Input id="name" value={form.name} onChange={(e) => set("name", e.target.value)} maxLength={140} placeholder="Named after your idea if left blank" />
              </Field>
              <Nav onBack={() => setStep(1)} onNext={createAndPlan} nextDisabled={creating} nextLabel={creating ? "Starting…" : "Propose concepts"} nextIcon={Sparkles} />
              {style.status === "running" && <p className="text-muted-foreground text-xs">Looking at your references…</p>}
            </div>
          )}

          {step === 3 && (
            <div className="space-y-5">
              {conceptRun.status === "running" && <WorkflowProgress state={conceptRun} title="Thinking up concepts" />}
              {conceptRun.error && <ErrorNote message={conceptRun.error} code={conceptRun.errorCode} onRetry={createAndPlan} />}
              {slideRun.status === "running" ? (
                <WorkflowProgress state={slideRun} title="Writing and designing your slides" />
              ) : (
                concepts.length > 0 && (
                  <>
                    <PreviewBanner show={conceptsFallback} />
                    <ul className="grid gap-3 md:grid-cols-2" role="radiogroup" aria-label="Concepts">
                      {concepts.map((c, i) => (
                        <li key={i}>
                          <button role="radio" aria-checked={chosen === i} onClick={() => setChosen(i)} className={cn("panel h-full w-full p-4 text-left transition-colors", chosen === i ? "border-primary ring-primary/40 ring-2" : "hover:border-foreground/20")}>
                            <span className="flex items-start justify-between gap-2">
                              <span className="font-display text-base font-semibold tracking-tight">{c.title}</span>
                              <span className="bg-muted shrink-0 rounded-md px-1.5 py-0.5 font-mono text-[0.625rem]">{c.slide_count} slides</span>
                            </span>
                            <span className="mt-2 block text-[0.9375rem] leading-snug font-medium">&ldquo;{c.hook}&rdquo;</span>
                            <dl className="text-muted-foreground mt-3 grid gap-1 text-xs leading-snug">
                              <div><dt className="text-foreground inline font-medium">For: </dt><dd className="inline">{c.audience}</dd></div>
                              <div><dt className="text-foreground inline font-medium">Angle: </dt><dd className="inline">{c.angle}</dd></div>
                              <div><dt className="text-foreground inline font-medium">Look: </dt><dd className="inline">{c.visual_direction} ({THEMES.find((t) => t.id === c.theme)?.label})</dd></div>
                              <div><dt className="text-foreground inline font-medium">Ends with: </dt><dd className="inline">{c.cta}</dd></div>
                              <div><dt className="text-foreground inline font-medium">Why it could work: </dt><dd className="inline">{c.why}</dd></div>
                            </dl>
                          </button>
                        </li>
                      ))}
                    </ul>
                    {slideRun.error && <ErrorNote message={slideRun.error} code={slideRun.errorCode} onRetry={generate} />}
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <Button variant="ghost" onClick={createAndPlan} disabled={conceptRun.status === "running"}><RefreshCw /> Other concepts</Button>
                      <Button onClick={generate} disabled={chosen == null}><Wand2 /> Create the slides</Button>
                    </div>
                  </>
                )
              )}
            </div>
          )}
        </motion.div>
      </AnimatePresence>

      {kitDialog && <BrandKitDialog kit={null} assets={assets} onClose={() => setKitDialog(false)} onSaved={(id) => { set("brandKitId", id); router.refresh(); }} />}
    </div>
  );
}

function Nav({ onBack, onNext, nextDisabled, nextLabel, nextIcon: Icon = ArrowRight }: { onBack: () => void; onNext: () => void; nextDisabled?: boolean; nextLabel: string; nextIcon?: typeof ArrowRight }) {
  return (
    <div className="flex items-center justify-between border-t pt-4">
      <Button variant="ghost" onClick={onBack}><ArrowLeft /> Back</Button>
      <Button onClick={onNext} disabled={nextDisabled}>{nextLabel} <Icon /></Button>
    </div>
  );
}

function AssetPicker({ title, hint, kind, items, selected, onToggle, onUploaded }: { title: string; hint: string; kind: AssetKind; items: ClientAsset[]; selected: string[]; onToggle: (id: string) => void; onUploaded: (asset: ClientAsset) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const upload = async (files: FileList | null) => {
    if (!files?.length) return;
    setBusy(true);
    for (const file of Array.from(files).slice(0, 6)) {
      const r = await uploadAsset(file, kind);
      if (r.ok) onUploaded(r.asset);
      else toast.error(r.error);
    }
    setBusy(false);
    if (input.current) input.current.value = "";
  };
  return (
    <div className="space-y-2">
      <p className="text-[0.8125rem] font-medium">{title}</p>
      <p className="text-muted-foreground text-xs leading-snug">{hint}</p>
      <div className="flex flex-wrap gap-2">
        {items.map((a) => (
          <button key={a.id} type="button" onClick={() => onToggle(a.id)} aria-pressed={selected.includes(a.id)} aria-label={a.description || a.name} className={cn("bg-muted relative size-24 overflow-hidden rounded-lg border", selected.includes(a.id) && "ring-primary ring-2")}>
            <AssetImage id={a.id} alt="" className="size-full" />
            {selected.includes(a.id) && <Check className="bg-primary text-primary-foreground absolute top-1 right-1 size-4 rounded-full p-0.5" />}
          </button>
        ))}
        <input ref={input} type="file" accept="image/png,image/jpeg,image/webp" multiple className="sr-only" onChange={(e) => upload(e.target.files)} aria-label={`Upload ${title}`} />
        <button type="button" onClick={() => input.current?.click()} disabled={busy} className="text-muted-foreground hover:text-foreground hover:border-foreground/30 flex size-24 flex-col items-center justify-center gap-1 rounded-lg border border-dashed text-xs">
          <ImagePlus className="size-4" /> {busy ? "Uploading…" : "Upload"}
        </button>
      </div>
    </div>
  );
}
