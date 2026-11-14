"use client";

import { ArrowLeft, Check, CloudOff, Copy, Download, Eye, Grid2x2Check, LayoutTemplate, Loader2, MoreHorizontal, Plus, Redo2, RefreshCw, Shuffle, Sparkles, Trash2, Undo2, Wand2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { AppSelect } from "@/components/ui/app-select";
import { Textarea } from "@/components/ui/textarea";
import { duplicateCreativeProject, planCreativePost, restoreCreativeVersion, saveCreativeSlides, saveCreativeTemplate, updateCreativeProject } from "@/lib/actions/creative";
import { useWorkflow } from "@/lib/ai/client";
import { readableOn } from "@/lib/creative/color";
import { syncContent } from "@/lib/creative/edit";
import { FORMATS, safeBox } from "@/lib/creative/formats";
import { composeSlide, recompose, uid, type AssetInfo, type ComposeBrand } from "@/lib/creative/layout";
import { thumbnail as renderThumbnail, renderSlide, type FontChoice, type ImageCache } from "@/lib/creative/render";
import { DEFAULT_COLORS, LAYOUTS, OBJECTIVES, THEMES, emptyContent, type BrandKit, type CreativeProject, type Layer, type LayoutId, type Slide, type ThemeId } from "@/lib/creative/types";
import { cn, formatDate } from "@/lib/utils";
import { ConfirmDialog, CopyButton, ErrorNote, TimeAgo, toastAction } from "../primitives";
import { SlideCanvas, type LayerPatch } from "./canvas";
import { ExportDialog, PreviewDialog } from "./export";
import { Inspector } from "./inspector";
import type { ClientAsset } from "./shared";

type Version = { id: string; version: number; note: string; created_at: string };
type SaveState = "saved" | "unsaved" | "saving" | "error";

const SUGGESTIONS = ["Make the headline larger", "More minimal background", "Make it feel more premium", "Use my product screenshot", "Make the text shorter", "Center everything"];

const bgOf = (s: Slide) => (s.background.type === "solid" ? s.background.color : s.background.type === "gradient" ? s.background.from : s.background.overlay);

/** Slide numbers ("3/7") and step numbers ("02") follow the order, so they're refreshed whenever slides move. */
function renumber(slides: Slide[]) {
  let step = 0;
  return slides.map((s, i) => {
    if (s.layout === "numbered") step += 1;
    return {
      ...s,
      layers: s.layers.map((l) => {
        if (l.kind !== "text") return l;
        if (l.id === `${s.id}-page`) return { ...l, text: `${i + 1}/${slides.length}` };
        if (l.id === `${s.id}-number` && /^\d+$/.test(l.text)) return { ...l, text: String(step).padStart(2, "0") };
        return l;
      }),
    };
  });
}

function cloneSlide(s: Slide): Slide {
  const id = uid();
  return { ...structuredClone(s), id, layers: s.layers.map((l) => ({ ...structuredClone(l), id: l.id.startsWith(s.id) ? id + l.id.slice(s.id.length) : `${id}-${uid().slice(0, 8)}` })) };
}

export function CreativeEditor({ project: initial, kits, assets: initialAssets, versions: initialVersions, campaigns, canEdit, handle }: {
  project: CreativeProject;
  kits: BrandKit[];
  assets: ClientAsset[];
  versions: Version[];
  campaigns: { id: string; name: string }[];
  canEdit: boolean;
  handle: string;
}) {
  const router = useRouter();
  const [project, setProject] = useState(initial);
  const [slides, setSlides] = useState<Slide[]>(initial.slides);
  const [index, setIndex] = useState(0);
  const [selected, setSelected] = useState<string | null>(null);
  const [assets, setAssets] = useState(initialAssets);
  const [versions, setVersions] = useState(initialVersions);
  const [save, setSave] = useState<SaveState>("saved");
  const [panel, setPanel] = useState<"design" | "post">("design");
  const [safeArea, setSafeArea] = useState(true);
  const [exportOpen, setExportOpen] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [templateOpen, setTemplateOpen] = useState(false);
  const [regenAll, setRegenAll] = useState(false);
  const [instruction, setInstruction] = useState("");
  const [thumbs, setThumbs] = useState<Record<string, { key: string; url: string }>>({});
  const [scale, setScale] = useState(0.4);
  const [dragFrom, setDragFrom] = useState<number | null>(null);

  const [images] = useState<ImageCache>(() => new Map());
  const past = useRef<Slide[][]>([]);
  const future = useRef<Slide[][]>([]);
  const [historyTick, setHistoryTick] = useState(0);
  const [hist, setHist] = useState({ past: 0, future: 0 });
  const version = useRef(initial.version);
  const slidesRef = useRef(slides);
  const dirty = useRef(false);
  const saving = useRef<Promise<void> | null>(null);
  const stageBox = useRef<HTMLDivElement>(null);

  const format = project.format;
  const f = FORMATS[format];
  const kit = kits.find((k) => k.id === project.brand_kit_id) ?? kits.find((k) => k.is_default) ?? kits[0] ?? null;
  const fonts: FontChoice = useMemo(() => ({ heading: kit?.heading_font ?? "bricolage", body: kit?.body_font ?? "geist" }), [kit?.heading_font, kit?.body_font]);
  const colors = useMemo(() => ({ ...DEFAULT_COLORS, ...(kit?.colors ?? {}) }), [kit]);
  const brand: ComposeBrand = useMemo(() => ({ colors, logoAssetId: kit?.logo_asset_id ?? null, handle }), [colors, kit?.logo_asset_id, handle]);
  const info: AssetInfo = useMemo(() => Object.fromEntries(assets.map((a) => [a.id, { kind: a.kind, width: a.width, height: a.height }])), [assets]);

  const slide = slides[Math.min(index, slides.length - 1)] ?? null;
  const layer = slide?.layers.find((l) => l.id === selected) ?? null;

  useEffect(() => {
    slidesRef.current = slides;
  }, [slides]);

  // History and autosave -------------------------------------------------------------

  const bump = useCallback(() => {
    setHistoryTick((t) => t + 1);
    setHist({ past: past.current.length, future: future.current.length });
  }, []);

  /** Replaces the slides as one undoable step. Server results use replace() so they're undoable too. */
  const replace = useCallback((value: Slide[], markDirty: boolean) => {
    past.current = [...past.current.slice(-79), slidesRef.current];
    future.current = [];
    slidesRef.current = value;
    setSlides(value);
    if (markDirty) {
      dirty.current = true;
      setSave("unsaved");
    }
    bump();
  }, [bump]);

  const commit = useCallback((next: Slide[] | ((prev: Slide[]) => Slide[])) => {
    if (!canEdit) return;
    const prev = slidesRef.current;
    const value = typeof next === "function" ? next(prev) : next;
    if (value === prev) return;
    replace(value, true);
  }, [canEdit, replace]);

  const persist = useCallback(async (snapshot?: string) => {
    if (saving.current) await saving.current;
    if (!dirty.current && !snapshot) return;
    const current = slidesRef.current;
    dirty.current = false;
    setSave("saving");
    const run = (async () => {
      let thumbnail: string | undefined;
      try {
        if (current[0]) thumbnail = await renderThumbnail(current[0], format, fonts, images);
      } catch {
        thumbnail = undefined;
      }
      const result = await saveCreativeSlides(project.id, { slides: current, thumbnail, baseVersion: version.current, snapshot });
      if (result.ok) {
        version.current = result.data.version;
        setSave(dirty.current ? "unsaved" : "saved");
      } else {
        dirty.current = true;
        setSave("error");
        toast.error(result.error);
      }
    })();
    saving.current = run;
    await run;
    saving.current = null;
  }, [project.id, format, fonts, images]);

  useEffect(() => {
    if (save !== "unsaved") return;
    const t = setTimeout(() => void persist(), 1200);
    return () => clearTimeout(t);
  }, [save, historyTick, persist]);

  // Copies made for another platform start without a cover image; draw one once the editor opens.
  useEffect(() => {
    if (!canEdit || initial.thumbnail || !initial.slides.length) return;
    const t = setTimeout(() => { dirty.current = true; void persist(); }, 800);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, on open
  }, []);

  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => { if (dirty.current) e.preventDefault(); };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, []);

  const undo = useCallback(() => {
    const prev = past.current.pop();
    if (!prev) return;
    future.current.push(slidesRef.current);
    dirty.current = true;
    slidesRef.current = prev;
    setSlides(prev);
    bump();
    setSave("unsaved");
  }, [bump]);
  const redo = useCallback(() => {
    const next = future.current.pop();
    if (!next) return;
    past.current.push(slidesRef.current);
    dirty.current = true;
    slidesRef.current = next;
    setSlides(next);
    bump();
    setSave("unsaved");
  }, [bump]);

  // Editing operations ---------------------------------------------------------------

  const updateSlide = useCallback((id: string, fn: (s: Slide) => Slide) => commit((prev) => prev.map((s) => (s.id === id ? fn(s) : s))), [commit]);
  const updateLayer = useCallback((next: Layer) => {
    if (!slide) return;
    updateSlide(slide.id, (s) => syncContent({ ...s, layers: s.layers.map((l) => (l.id === next.id ? next : l)) }));
  }, [slide, updateSlide]);
  const onCanvasChange = useCallback((id: string, patch: LayerPatch) => {
    if (!slide) return;
    updateSlide(slide.id, (s) => syncContent({ ...s, layers: s.layers.map((l) => (l.id === id ? ({ ...l, ...patch } as Layer) : l)) }));
  }, [slide, updateSlide]);

  const order = (dir: "up" | "down" | "front" | "back") => {
    if (!slide || !layer) return;
    updateSlide(slide.id, (s) => {
      const layers = [...s.layers];
      const i = layers.findIndex((l) => l.id === layer.id);
      const [item] = layers.splice(i, 1);
      const to = dir === "up" ? Math.min(layers.length, i + 1) : dir === "down" ? Math.max(0, i - 1) : dir === "front" ? layers.length : 0;
      layers.splice(to, 0, item);
      return { ...s, layers };
    });
  };
  const removeLayer = () => {
    if (!slide || !layer) return;
    updateSlide(slide.id, (s) => syncContent({ ...s, layers: s.layers.filter((l) => l.id !== layer.id) }));
    setSelected(null);
  };
  const duplicateLayer = () => {
    if (!slide || !layer) return;
    const copy = { ...structuredClone(layer), id: `${slide.id}-${uid().slice(0, 8)}`, name: `${layer.name} copy`, x: layer.x + 30, y: layer.y + 30 };
    updateSlide(slide.id, (s) => ({ ...s, layers: [...s.layers, copy] }));
    setSelected(copy.id);
  };
  const addLayer = (kind: "text" | "rect" | "circle" | "image", assetId?: string) => {
    if (!slide) return;
    const box = safeBox(format);
    const id = `${slide.id}-${uid().slice(0, 8)}`;
    const base = { id, rotation: 0, opacity: 1 };
    let next: Layer;
    if (kind === "text") {
      next = { ...base, kind: "text", name: "Text", text: "Your text", font: "body", size: Math.max(f.minTextSize + 16, 52), weight: 600, color: readableOn(bgOf(slide)), align: "left", lineHeight: 1.2, letterSpacing: 0, uppercase: false, fit: true, background: null, x: box.x, y: f.height / 2 - 70, w: box.w, h: 140 };
    } else if (kind === "image" && assetId) {
      const a = assets.find((x) => x.id === assetId);
      const ratio = a ? a.height / a.width : 1;
      const w = Math.round(box.w * (ratio > 1.4 ? 0.5 : 0.8));
      const h = Math.min(Math.round(w * ratio), box.h);
      next = { ...base, kind: "image", name: a?.kind === "logo" ? "Logo" : "Image", assetId, fit: a?.kind === "logo" ? "contain" : "cover", radius: a?.kind === "logo" ? 0 : 24, frame: a?.kind === "screenshot" ? (ratio > 1.4 ? "phone" : "browser") : "none", shadow: a?.kind === "screenshot", x: Math.round((f.width - w) / 2), y: Math.round((f.height - h) / 2), w, h };
    } else {
      next = { ...base, kind: "shape", name: kind === "circle" ? "Circle" : "Box", shape: kind === "circle" ? "circle" : "rect", color: colors.accent, radius: 24, x: f.width / 2 - 120, y: f.height / 2 - 120, w: 240, h: 240 };
    }
    updateSlide(slide.id, (s) => ({ ...s, layers: [...s.layers, next] }));
    setSelected(id);
  };
  const relayout = (layout: LayoutId) => {
    if (!slide) return;
    const firstShot = assets.find((a) => a.kind === "screenshot")?.id ?? "";
    const content = { ...slide.content, imageAssetId: (layout === "screenshot" || layout === "split") && !slide.content.imageAssetId ? firstShot : slide.content.imageAssetId };
    const next = composeSlide({ role: slide.role, layout, content, backgroundAssetId: slide.background.type === "image" ? slide.background.assetId : undefined }, { format, theme: project.theme, colors, brand, index, total: slides.length, assets: info, slideId: slide.id });
    if ((layout === "screenshot" || layout === "split") && next.layout !== layout) toast.message("That layout needs a real product screenshot. Upload one in the Images tab first.");
    updateSlide(slide.id, () => next);
    setSelected(null);
  };
  const addSlide = (layout: LayoutId) => {
    const content = { ...emptyContent(), headline: layout === "cta" ? "Your call to action" : "Your headline", body: layout === "list" || layout === "comparison" ? "" : "A short line that adds detail.", bullets: layout === "list" ? ["First point", "Second point", "Third point"] : layout === "comparison" ? ["Before | After", "Before | After"] : [], cta: layout === "cta" ? "Learn more" : "", imageAssetId: layout === "screenshot" || layout === "split" ? (assets.find((a) => a.kind === "screenshot")?.id ?? "") : "" };
    const role = layout === "cover" ? "hook" : layout === "cta" ? "cta" : layout === "comparison" ? "comparison" : layout === "screenshot" ? "how" : "point";
    const at = index + 1;
    const next = composeSlide({ role, layout, content }, { format, theme: project.theme, colors, brand, index: at, total: slides.length + 1, assets: info });
    if (slides.length >= f.maxSlides) return toast.error(`${f.short} allows up to ${f.maxSlides} slides.`);
    commit((prev) => renumber([...prev.slice(0, at), next, ...prev.slice(at)]));
    setIndex(at);
    setSelected(null);
  };
  const duplicateSlide = (i: number) => {
    if (slides.length >= f.maxSlides) return toast.error(`${f.short} allows up to ${f.maxSlides} slides.`);
    commit((prev) => renumber([...prev.slice(0, i + 1), cloneSlide(prev[i]), ...prev.slice(i + 1)]));
    setIndex(i + 1);
  };
  const deleteSlide = (i: number) => {
    if (slides.length <= 1) return toast.error("A carousel needs at least one slide.");
    commit((prev) => renumber(prev.filter((_, j) => j !== i)));
    setIndex((x) => Math.max(0, Math.min(x, slides.length - 2)));
    setSelected(null);
  };
  const move = (from: number, to: number) => {
    if (from === to) return;
    commit((prev) => {
      const list = [...prev];
      const [item] = list.splice(from, 1);
      list.splice(to, 0, item);
      return renumber(list);
    });
    setIndex(to);
  };
  const restyle = async (patch: { theme?: ThemeId; brand_kit_id?: string }) => {
    const nextKit = kits.find((k) => k.id === (patch.brand_kit_id ?? project.brand_kit_id)) ?? kit;
    const nextColors = { ...DEFAULT_COLORS, ...(nextKit?.colors ?? {}) };
    const theme = patch.theme ?? project.theme;
    commit((prev) => recompose(prev, { format, theme, colors: nextColors, brand: { colors: nextColors, logoAssetId: nextKit?.logo_asset_id ?? null, handle }, assets: info }));
    setProject((p) => ({ ...p, ...patch }) as CreativeProject);
    await toastAction(updateCreativeProject(project.id, patch));
  };

  // Keyboard -------------------------------------------------------------------------

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (t.closest("input, textarea, select, [contenteditable=true], [role=dialog]")) return;
      const mod = e.metaKey || e.ctrlKey;
      if (mod && e.key.toLowerCase() === "z") { e.preventDefault(); if (e.shiftKey) redo(); else undo(); return; }
      if (mod && e.key.toLowerCase() === "y") { e.preventDefault(); redo(); return; }
      if (mod && e.key.toLowerCase() === "s") { e.preventDefault(); void persist(); return; }
      if (!layer || !slide) return;
      if (e.key === "Delete" || e.key === "Backspace") { e.preventDefault(); removeLayer(); return; }
      if (mod && e.key.toLowerCase() === "d") { e.preventDefault(); duplicateLayer(); return; }
      if (e.key === "Escape") { setSelected(null); return; }
      const step = e.shiftKey ? 20 : 2;
      const delta = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key];
      if (delta) { e.preventDefault(); updateLayer({ ...layer, x: layer.x + delta[0], y: layer.y + delta[1] }); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  // Canvas size and thumbnails --------------------------------------------------------

  useEffect(() => {
    const el = stageBox.current;
    if (!el) return;
    const fit = () => setScale(Math.max(0.15, Math.min((el.clientWidth - 40) / f.width, (el.clientHeight - 40) / f.height)));
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, [f.width, f.height]);

  useEffect(() => {
    let live = true;
    const t = setTimeout(async () => {
      const next: Record<string, { key: string; url: string }> = {};
      for (const s of slides) {
        const key = JSON.stringify(s) + fonts.heading + fonts.body;
        const old = thumbs[s.id];
        if (old?.key === key) { next[s.id] = old; continue; }
        try {
          const { canvas } = await renderSlide(s, format, fonts, images, 0.16);
          next[s.id] = { key, url: canvas.toDataURL("image/jpeg", 0.7) };
        } catch {
          // A failed thumbnail leaves the slot empty; the canvas still shows the slide.
        }
        if (!live) return;
      }
      if (live) setThumbs(next);
    }, 350);
    return () => { live = false; clearTimeout(t); };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- thumbs is the cache being rebuilt
  }, [slides, fonts, format, images]);

  // AI -------------------------------------------------------------------------------

  const edit = useWorkflow("creative_edit");
  const regen = useWorkflow("creative_slides");
  const busy = edit.status === "running" || regen.status === "running";

  const runEdit = async (mode: "edit" | "regenerate" | "variation", text = instruction) => {
    if (!slide || busy) return;
    if (mode === "edit" && text.trim().length < 2) return toast.error("Describe the change you want.");
    await persist();
    const result = await edit.run({ projectId: project.id, slideId: slide.id, instruction: text.trim(), selectedLayerId: selected, mode });
    if (!result) return;
    const out = result.output as { summary: string; slides: Slide[]; slideId: string; version: number };
    replace(out.slides, false);
    version.current = out.version;
    const at = out.slides.findIndex((s) => s.id === out.slideId);
    if (at >= 0) setIndex(at);
    setSelected(null);
    setInstruction("");
    toast.success(out.summary || "Done", { description: result.isFallback ? "Made without AI: no ANTHROPIC_API_KEY is configured." : undefined });
  };

  const regenerateAll = async () => {
    await persist();
    const result = await regen.run({ projectId: project.id, conceptIndex: -1, slideCount: slides.length });
    if (!result) return;
    const out = result.output as { slides: Slide[]; version: number; theme: ThemeId; caption: string };
    replace(out.slides, false);
    version.current = out.version;
    setProject((p) => ({ ...p, theme: out.theme, caption: out.caption, is_fallback: result.isFallback }));
    setIndex(0);
    setSelected(null);
    toast.success("All slides rewritten");
    router.refresh();
  };

  // Render ---------------------------------------------------------------------------

  if (!slide) {
    return (
      <div className="panel mx-auto max-w-lg p-8 text-center">
        <p className="font-display text-lg font-semibold">No slides yet</p>
        <p className="text-muted-foreground mt-1 text-sm">Add a first slide, or go back and generate the carousel from a concept.</p>
        {canEdit && <Button className="mt-4" onClick={() => { const s = composeSlide({ role: "hook", layout: "cover", content: { ...emptyContent(), headline: "Your hook" } }, { format, theme: project.theme, colors, brand, index: 0, total: 1, assets: info }); commit([s]); }}><Plus /> Add a slide</Button>}
      </div>
    );
  }

  return (
    <div className="-mx-4 -my-7 flex h-[calc(100dvh-3.5rem)] flex-col md:-mx-8 md:-my-9">
      {/* Top bar */}
      <header className="bg-background/80 flex flex-wrap items-center gap-2 border-b px-3 py-2 backdrop-blur">
        <Link href="/app/creative" className="text-muted-foreground hover:text-foreground flex items-center gap-1 text-xs" aria-label="Back to the Creative Studio"><ArrowLeft className="size-3.5" /> Studio</Link>
        <span className="bg-border h-4 w-px" />
        <Input
          aria-label="Project name"
          defaultValue={project.name}
          disabled={!canEdit}
          onBlur={async (e) => { const name = e.target.value.trim(); if (name && name !== project.name) { setProject((p) => ({ ...p, name })); await toastAction(updateCreativeProject(project.id, { name })); } }}
          className="h-7 w-56 border-transparent bg-transparent font-medium hover:border-input"
        />
        <span className="bg-muted text-muted-foreground rounded-md px-1.5 py-0.5 font-mono text-[0.625rem] uppercase">{f.short} · {f.width}×{f.height}</span>
        <SaveIndicator state={save} canEdit={canEdit} onRetry={() => void persist()} />
        <div className="ml-auto flex flex-wrap items-center gap-1">
          <Button size="icon-sm" variant="ghost" onClick={undo} disabled={!hist.past} aria-label="Undo" title="Undo (Ctrl+Z)"><Undo2 /></Button>
          <Button size="icon-sm" variant="ghost" onClick={redo} disabled={!hist.future} aria-label="Redo" title="Redo (Ctrl+Shift+Z)"><Redo2 /></Button>
          <Button size="sm" variant={safeArea ? "secondary" : "ghost"} onClick={() => setSafeArea((v) => !v)} aria-pressed={safeArea} title="Show where the platform's interface may cover the slide"><Grid2x2Check /> Safe area</Button>
          <Button size="sm" variant="ghost" onClick={() => setPreviewOpen(true)}><Eye /> Preview</Button>
          {canEdit && (
            <DropdownMenu>
              <DropdownMenuTrigger render={<Button size="icon-sm" variant="ghost" aria-label="More" />}><MoreHorizontal /></DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-60">
                {(Object.keys(FORMATS) as (keyof typeof FORMATS)[]).filter((x) => x !== format).map((x) => (
                  <DropdownMenuItem key={x} onClick={async () => { await persist(); const r = await toastAction(duplicateCreativeProject(project.id, x), `${FORMATS[x].short} version created`); if (r.data) router.push(`/app/creative/${r.data.id}`); }}>
                    <Shuffle /> Make a {FORMATS[x].short} version
                  </DropdownMenuItem>
                ))}
                <DropdownMenuItem onClick={async () => { await persist(); const r = await toastAction(duplicateCreativeProject(project.id), "Duplicated"); if (r.data) router.push(`/app/creative/${r.data.id}`); }}><Copy /> Duplicate project</DropdownMenuItem>
                <DropdownMenuItem onClick={() => setTemplateOpen(true)}><LayoutTemplate /> Save as template</DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={async () => { await persist("Saved by hand"); setVersions((v) => [{ id: uid(), version: version.current, note: "Saved by hand", created_at: new Date().toISOString() }, ...v]); router.refresh(); }}><Check /> Save a version</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          )}
          <Button size="sm" onClick={async () => { await persist(); setExportOpen(true); }}><Download /> Export</Button>
        </div>
      </header>

      {project.is_fallback && (
        <div className="bg-amber-soft text-amber-ink border-b px-4 py-1.5 text-xs" role="note">
          Written from templates, not AI: no ANTHROPIC_API_KEY is configured. Text in [brackets] needs your own words.
        </div>
      )}
      {!canEdit && <div className="bg-muted text-muted-foreground border-b px-4 py-1.5 text-xs">You have view-only access. You can preview and export, but not change this carousel.</div>}

      <div className="flex min-h-0 flex-1">
        {/* Slides */}
        <aside className="w-36 shrink-0 overflow-y-auto border-r p-2.5" aria-label="Slides">
          <ol className="space-y-2.5">
            {slides.map((s, i) => (
              <li
                key={s.id}
                draggable={canEdit}
                onDragStart={() => setDragFrom(i)}
                onDragOver={(e) => e.preventDefault()}
                onDrop={() => { if (dragFrom != null) move(dragFrom, i); setDragFrom(null); }}
                className={cn("group relative", dragFrom === i && "opacity-40")}
              >
                <button onClick={() => { setIndex(i); setSelected(null); }} aria-label={`Slide ${i + 1}`} aria-current={i === index} className={cn("bg-muted block w-full overflow-hidden rounded-md border-2 transition-colors", i === index ? "border-primary" : "border-transparent hover:border-foreground/20")} style={{ aspectRatio: `${f.width} / ${f.height}` }}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {thumbs[s.id] ? <img src={thumbs[s.id].url} alt="" className="size-full" /> : <span className="block size-full animate-pulse" />}
                </button>
                <span className="text-muted-foreground mt-0.5 flex items-center justify-between font-mono text-[0.625rem]">
                  {i + 1}
                  {canEdit && (
                    <span className="flex gap-0.5 opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100">
                      <button onClick={() => duplicateSlide(i)} aria-label={`Duplicate slide ${i + 1}`} className="hover:text-foreground"><Copy className="size-3" /></button>
                      <button onClick={() => deleteSlide(i)} aria-label={`Delete slide ${i + 1}`} className="hover:text-destructive"><Trash2 className="size-3" /></button>
                    </span>
                  )}
                </span>
              </li>
            ))}
          </ol>
          {canEdit && (
            <DropdownMenu>
              <DropdownMenuTrigger render={<Button variant="outline" size="sm" className="mt-3 w-full" />}><Plus /> Slide</DropdownMenuTrigger>
              <DropdownMenuContent className="w-48">
                {LAYOUTS.map((l) => <DropdownMenuItem key={l.id} onClick={() => addSlide(l.id)}>{l.label}</DropdownMenuItem>)}
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        </aside>

        {/* Canvas */}
        <main className="flex min-w-0 flex-1 flex-col">
          <div ref={stageBox} className="bg-muted/30 relative flex min-h-0 flex-1 items-center justify-center overflow-hidden [background-image:radial-gradient(circle,rgb(255_255_255/0.05)_1px,transparent_1px)] [background-size:18px_18px]">
            <SlideCanvas slide={slide} format={format} fonts={fonts} images={images} scale={scale} selectedId={canEdit ? selected : null} showSafeArea={safeArea} onSelect={(id) => canEdit && setSelected(id)} onChange={onCanvasChange} />
            {busy && (
              <div className="bg-background/60 absolute inset-0 flex items-center justify-center backdrop-blur-[2px]" role="status">
                <span className="panel flex items-center gap-2 px-4 py-2.5 text-[0.8125rem]"><Loader2 className="text-primary size-4 animate-spin" /> {(edit.status === "running" ? edit : regen).stageLabel || "Working…"}</span>
              </div>
            )}
            <span className="text-muted-foreground absolute bottom-2 left-3 font-mono text-[0.625rem]">Slide {index + 1} of {slides.length} · {Math.round(scale * 100)}% · double-click text to edit</span>
          </div>
          {canEdit && (
            <div className="border-t p-3">
              <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); void runEdit("edit"); }}>
                <div className="relative flex-1">
                  <Sparkles className="text-primary absolute top-1/2 left-3 size-3.5 -translate-y-1/2" />
                  <Input value={instruction} onChange={(e) => setInstruction(e.target.value)} disabled={busy} maxLength={600} placeholder={layer ? `Change "${layer.name}"… e.g. make it bigger` : "Describe a change to this slide… e.g. make it more minimal"} className="pl-8.5" aria-label="Describe a change" />
                </div>
                <Button type="submit" disabled={busy || instruction.trim().length < 2}><Wand2 /> Apply</Button>
              </form>
              <div className="mt-2 flex flex-wrap items-center gap-1.5">
                {SUGGESTIONS.map((s) => (
                  <button key={s} disabled={busy} onClick={() => void runEdit("edit", s)} className="bg-muted/70 hover:bg-muted text-muted-foreground hover:text-foreground rounded-full px-2.5 py-1 text-[0.6875rem] transition-colors disabled:opacity-50">{s}</button>
                ))}
                <span className="bg-border mx-1 h-4 w-px" />
                <Button size="xs" variant="ghost" disabled={busy} onClick={() => void runEdit("variation")}><Shuffle /> Another variation</Button>
                <Button size="xs" variant="ghost" disabled={busy} onClick={() => void runEdit("regenerate")}><RefreshCw /> Rewrite slide</Button>
                <Button size="xs" variant="ghost" disabled={busy || !project.concept} onClick={() => setRegenAll(true)} title={project.concept ? undefined : "Generate from a concept first"}><RefreshCw /> Rewrite all</Button>
              </div>
              {(edit.error || regen.error) && <div className="mt-2"><ErrorNote message={(edit.error || regen.error)!} code={edit.errorCode || regen.errorCode} /></div>}
            </div>
          )}
        </main>

        {/* Inspector */}
        <aside className="w-72 shrink-0 overflow-y-auto border-l" aria-label="Properties">
          <div className="bg-muted/60 m-3 grid grid-cols-2 gap-0.5 rounded-lg p-0.5">
            {(["design", "post"] as const).map((p) => (
              <button key={p} onClick={() => setPanel(p)} aria-pressed={panel === p} className={cn("rounded-md py-1 text-xs capitalize", panel === p ? "bg-background shadow-sm" : "text-muted-foreground")}>{p === "design" ? "Design" : "Post & project"}</button>
            ))}
          </div>
          {panel === "design" ? (
            canEdit ? (
              <Inspector
                slide={slide}
                layer={layer}
                colors={colors}
                assets={assets}
                onLayer={updateLayer}
                onSlide={(patch) => updateSlide(slide.id, (s) => ({ ...s, ...patch }))}
                onOrder={order}
                onRemoveLayer={removeLayer}
                onDuplicateLayer={duplicateLayer}
                onSelectLayer={setSelected}
                onAdd={addLayer}
                onRelayout={relayout}
                onAssetAdded={(a) => setAssets((l) => [a, ...l])}
              />
            ) : (
              <p className="text-muted-foreground px-4 text-xs">View only.</p>
            )
          ) : (
            <PostPanel
              project={project}
              setProject={setProject}
              kits={kits}
              campaigns={campaigns}
              versions={versions}
              canEdit={canEdit}
              onRestyle={restyle}
              onRestore={async (v) => {
                await persist();
                const r = await toastAction(restoreCreativeVersion(project.id, v.id), `Restored version ${v.version}`);
                if (r.data) {
                  replace(r.data.slides, false);
                  version.current = r.data.version;
                  setIndex(0);
                  router.refresh();
                }
              }}
            />
          )}
        </aside>
      </div>

      <ExportDialog open={exportOpen} onOpenChange={setExportOpen} slides={slides} format={format} fonts={fonts} images={images} assets={assets} projectName={project.name} caption={project.caption} hashtags={project.hashtags} currentIndex={index} onJump={(i) => { setIndex(i); setSelected(null); }} />
      <PreviewDialog open={previewOpen} onOpenChange={setPreviewOpen} slides={slides} format={format} fonts={fonts} images={images} startIndex={index} handle={handle} />
      <TemplateDialog open={templateOpen} onOpenChange={setTemplateOpen} defaultName={project.name} onSave={async (name) => { await persist(); const r = await toastAction(saveCreativeTemplate(project.id, name), "Template saved"); return r.ok; }} />
      <ConfirmDialog open={regenAll} onOpenChange={setRegenAll} title="Rewrite every slide?" body="Growth OS writes the carousel again from its concept and lays it out fresh. Your current slides are kept as a version you can restore." confirmLabel="Rewrite all" onConfirm={regenerateAll} />
    </div>
  );
}

function SaveIndicator({ state, canEdit, onRetry }: { state: SaveState; canEdit: boolean; onRetry: () => void }) {
  if (!canEdit) return null;
  if (state === "saving") return <span className="text-muted-foreground flex items-center gap-1 text-xs"><Loader2 className="size-3 animate-spin" /> Saving</span>;
  if (state === "unsaved") return <span className="text-muted-foreground text-xs">Unsaved changes</span>;
  if (state === "error") return <button onClick={onRetry} className="text-clay-ink flex items-center gap-1 text-xs"><CloudOff className="size-3" /> Not saved. Retry</button>;
  return <span className="text-muted-foreground flex items-center gap-1 text-xs"><Check className="text-primary size-3" /> Saved</span>;
}

function PostPanel({ project, setProject, kits, campaigns, versions, canEdit, onRestyle, onRestore }: {
  project: CreativeProject;
  setProject: React.Dispatch<React.SetStateAction<CreativeProject>>;
  kits: BrandKit[];
  campaigns: { id: string; name: string }[];
  versions: Version[];
  canEdit: boolean;
  onRestyle: (patch: { theme?: ThemeId; brand_kit_id?: string }) => Promise<void>;
  onRestore: (v: Version) => Promise<void>;
}) {
  const [caption, setCaption] = useState(project.caption);
  const [tags, setTags] = useState(project.hashtags.join(" "));
  const [due, setDue] = useState("");
  const saveField = async (patch: Record<string, unknown>) => {
    setProject((p) => ({ ...p, ...patch }) as CreativeProject);
    await toastAction(updateCreativeProject(project.id, patch));
  };
  const section = "space-y-2 border-b px-4 py-3.5";
  const label = "text-muted-foreground mb-1 block font-mono text-[0.625rem] tracking-wider uppercase";
  return (
    <div className="text-[0.8125rem]">
      <section className={section}>
        <div className="flex items-center justify-between"><span className={label}>Caption</span><CopyButton text={[caption, tags].filter(Boolean).join("\n\n")} /></div>
        <Textarea value={caption} disabled={!canEdit} onChange={(e) => setCaption(e.target.value)} onBlur={() => caption !== project.caption && saveField({ caption })} maxLength={2200} className="min-h-28 text-xs" aria-label="Caption" />
        <span className={label}>Hashtags</span>
        <Input value={tags} disabled={!canEdit} onChange={(e) => setTags(e.target.value)} onBlur={() => { const hashtags = tags.split(/[\s,]+/).filter(Boolean).slice(0, 30); if (hashtags.join(" ") !== project.hashtags.join(" ")) void saveField({ hashtags }); }} className="h-7 text-xs" aria-label="Hashtags" placeholder="#saas #invoicing" />
      </section>
      <section className={section}>
        <span className={label}>Look</span>
        <AppSelect value={project.theme} disabled={!canEdit} onChange={(v) => onRestyle({ theme: v as ThemeId })} aria-label="Theme" options={THEMES.map((t) => ({ value: t.id, label: t.label }))} />
        {kits.length > 0 && <AppSelect value={project.brand_kit_id ?? kits.find((k) => k.is_default)?.id ?? kits[0].id} disabled={!canEdit} onChange={(v) => onRestyle({ brand_kit_id: v })} aria-label="Brand kit" options={kits.map((k) => ({ value: k.id, label: k.name }))} />}
        <p className="text-muted-foreground text-[0.6875rem] leading-snug">Changing the look lays every slide out again with the same words.</p>
      </section>
      <section className={section}>
        <span className={label}>Objective</span>
        <AppSelect value={project.objective} disabled={!canEdit} onChange={(v) => saveField({ objective: v })} aria-label="Objective" options={OBJECTIVES.map((o) => ({ value: o.id, label: o.label }))} />
        <span className={label}>Campaign</span>
        <AppSelect value={project.campaign_id ?? "none"} disabled={!canEdit} onChange={(v) => saveField({ campaign_id: v === "none" ? null : v })} aria-label="Campaign" options={[{ value: "none", label: "No campaign" }, ...campaigns.map((c) => ({ value: c.id, label: c.name }))]} />
        <span className={label}>Status</span>
        <AppSelect value={project.status} disabled={!canEdit} onChange={(v) => saveField({ status: v })} aria-label="Status" options={[{ value: "draft", label: "Draft" }, { value: "ready", label: "Ready to post" }, { value: "archived", label: "Archived" }]} />
      </section>
      {canEdit && (
        <section className={section}>
          <span className={label}>Plan the post</span>
          <p className="text-muted-foreground text-[0.6875rem] leading-snug">Growth OS doesn&apos;t post for you. This adds a task with the steps to post it yourself.</p>
          <div className="flex gap-1.5">
            <Input type="date" value={due} onChange={(e) => setDue(e.target.value)} className="h-7 text-xs" aria-label="Post date" />
            <Button size="sm" variant="outline" onClick={() => toastAction(planCreativePost(project.id, due || null), "Task added to your tasks")}>Add task</Button>
          </div>
        </section>
      )}
      {project.concept && (
        <section className={section}>
          <span className={label}>Concept</span>
          <p className="font-medium">{project.concept.title}</p>
          <p className="text-muted-foreground text-xs leading-snug">{project.concept.angle}</p>
        </section>
      )}
      <section className="space-y-1 px-4 py-3.5">
        <span className={label}>Versions</span>
        {versions.length === 0 ? (
          <p className="text-muted-foreground text-xs">Versions are saved when slides are generated, rewritten, restored or saved by hand.</p>
        ) : (
          <ul className="space-y-1">
            {versions.map((v) => (
              <li key={v.id} className="flex items-center gap-2 text-xs">
                <span className="text-muted-foreground font-mono">v{v.version}</span>
                <span className="min-w-0 flex-1 truncate" title={v.note}>{v.note || "Saved"}</span>
                <span className="text-muted-foreground shrink-0 text-[0.625rem]" title={formatDate(v.created_at)}><TimeAgo date={v.created_at} /></span>
                {canEdit && <button onClick={() => onRestore(v)} className="text-primary shrink-0 text-[0.6875rem] hover:underline">Restore</button>}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

function TemplateDialog({ open, onOpenChange, defaultName, onSave }: { open: boolean; onOpenChange: (o: boolean) => void; defaultName: string; onSave: (name: string) => Promise<boolean> }) {
  const [name, setName] = useState(defaultName);
  const [pending, setPending] = useState(false);
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader><DialogTitle>Save as template</DialogTitle></DialogHeader>
        <p className="text-muted-foreground text-[0.8125rem]">Keeps this carousel&apos;s look and slide layouts, so you can reuse the design with new words.</p>
        <Input value={name} onChange={(e) => setName(e.target.value)} maxLength={120} aria-label="Template name" />
        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button disabled={pending || !name.trim()} onClick={async () => { setPending(true); const ok = await onSave(name.trim()); setPending(false); if (ok) onOpenChange(false); }}>{pending ? "Saving…" : "Save template"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

