"use client";

import { AlertTriangle, CheckCircle2, ChevronLeft, ChevronRight, Download, Info, Loader2, XCircle } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { preflight, type Check } from "@/lib/creative/checks";
import { FORMATS, safeBox } from "@/lib/creative/formats";
import { canvasToBlob, renderSlide, type FontChoice, type ImageCache } from "@/lib/creative/render";
import type { FormatId, Slide } from "@/lib/creative/types";
import { cn } from "@/lib/utils";
import { CopyButton } from "../primitives";
import type { ClientAsset } from "./shared";

const slug = (name: string) => name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60) || "carousel";

function save(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

export function ExportDialog({ open, onOpenChange, slides, format, fonts, images, assets, projectName, caption, hashtags, currentIndex, onJump }: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  slides: Slide[];
  format: FormatId;
  fonts: FontChoice;
  images: ImageCache;
  assets: ClientAsset[];
  projectName: string;
  caption: string;
  hashtags: string[];
  currentIndex: number;
  onJump: (index: number) => void;
}) {
  const f = FORMATS[format];
  const [checks, setChecks] = useState<Check[] | null>(null);
  const [type, setType] = useState<"png" | "jpg">("png");
  const [scope, setScope] = useState<"all" | "current">("all");
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    let live = true;
    (async () => {
      setChecks(null);
      const measured: Record<string, number> = {};
      for (const s of slides) Object.assign(measured, (await renderSlide(s, format, fonts, images, 0.2)).measured);
      const imageSizes = Object.fromEntries(assets.map((a) => [a.id, { width: a.width, height: a.height }]));
      if (live) setChecks(preflight(slides, format, { measured, imageSizes }));
    })();
    return () => { live = false; };
  }, [open, slides, format, fonts, images, assets]);

  const errors = checks?.filter((c) => c.level === "error") ?? [];
  const warnings = checks?.filter((c) => c.level === "warning") ?? [];
  const chosen = scope === "all" ? slides.map((s, i) => [s, i] as const) : [[slides[currentIndex], currentIndex] as const];

  const renderAll = async () => {
    const out: { name: string; blob: Blob }[] = [];
    for (const [slide, i] of chosen) {
      setBusy(`Rendering slide ${i + 1} of ${slides.length}`);
      const { canvas } = await renderSlide(slide, format, fonts, images, 1);
      // The file must be exactly the platform's size; anything else is a bug, not something to ship.
      if (canvas.width !== f.width || canvas.height !== f.height) throw new Error(`Slide ${i + 1} rendered at ${canvas.width}×${canvas.height} instead of ${f.width}×${f.height}.`);
      out.push({ name: `${slug(projectName)}-${String(i + 1).padStart(2, "0")}.${type}`, blob: await canvasToBlob(canvas, type, 0.95) });
    }
    return out;
  };

  const run = async (mode: "zip" | "files") => {
    try {
      const files = await renderAll();
      if (mode === "zip" && files.length > 1) {
        setBusy("Packing the ZIP");
        const { default: JSZip } = await import("jszip");
        const zip = new JSZip();
        for (const file of files) zip.file(file.name, file.blob);
        if (caption || hashtags.length) zip.file("caption.txt", [caption, hashtags.join(" ")].filter(Boolean).join("\n\n"));
        save(await zip.generateAsync({ type: "blob" }), `${slug(projectName)}.zip`);
      } else {
        for (const file of files) {
          save(file.blob, file.name);
          await new Promise((r) => setTimeout(r, 250));
        }
      }
      toast.success(files.length === 1 ? "Slide exported" : `${files.length} slides exported`);
    } catch (error) {
      toast.error((error as Error).message || "The export failed. Please try again.");
    } finally {
      setBusy(null);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Export</DialogTitle>
          <DialogDescription>
            {f.short} at {f.width}×{f.height}px. Growth OS doesn&apos;t post to {f.platform === "tiktok" ? "TikTok" : "Instagram"}: download the images and post them yourself.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-2" aria-live="polite">
          {!checks ? (
            <p className="text-muted-foreground flex items-center gap-2 text-xs"><Loader2 className="size-3.5 animate-spin" /> Checking every slide…</p>
          ) : !checks.length ? (
            <p className="text-forest-ink bg-forest-soft flex items-center gap-2 rounded-lg px-3 py-2 text-xs"><CheckCircle2 className="size-3.5" /> Every slide passed: text inside the safe area, readable sizes and contrast.</p>
          ) : (
            <ul className="max-h-48 space-y-1 overflow-y-auto">
              {[...errors, ...warnings].map((c, i) => (
                <li key={i}>
                  <button onClick={() => { if (c.slide) { onJump(c.slide - 1); onOpenChange(false); } }} className={cn("flex w-full items-start gap-2 rounded-md px-2.5 py-1.5 text-left text-xs", c.level === "error" ? "bg-clay-soft text-clay-ink" : "bg-amber-soft text-amber-ink")}>
                    {c.level === "error" ? <XCircle className="mt-0.5 size-3.5 shrink-0" /> : <AlertTriangle className="mt-0.5 size-3.5 shrink-0" />}
                    <span>{c.slide ? <strong className="font-medium">Slide {c.slide}: </strong> : null}{c.message}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="grid grid-cols-2 gap-3">
          <Choice label="File type" value={type} onChange={(v) => setType(v as "png" | "jpg")} options={[["png", "PNG", "Sharpest"], ["jpg", "JPG", "Smaller files"]]} />
          <Choice label="Slides" value={scope} onChange={(v) => setScope(v as "all" | "current")} options={[["all", `All ${slides.length}`, ""], ["current", `Slide ${currentIndex + 1}`, ""]]} />
        </div>

        {errors.length > 0 && <p className="text-clay-ink text-xs">Fix the errors above first, or export anyway if you&apos;re sure.</p>}
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => run("zip")} disabled={Boolean(busy)}>{busy ? <Loader2 className="animate-spin" /> : <Download />} {busy ?? (chosen.length > 1 ? "Download ZIP" : "Download")}</Button>
          {chosen.length > 1 && <Button variant="outline" onClick={() => run("files")} disabled={Boolean(busy)}>Separate files</Button>}
        </div>

        {(caption || hashtags.length > 0) && (
          <div className="bg-muted/50 rounded-lg p-3">
            <div className="mb-1 flex items-center justify-between"><span className="text-xs font-medium">Caption</span><CopyButton text={[caption, hashtags.join(" ")].filter(Boolean).join("\n\n")} /></div>
            <p className="text-muted-foreground line-clamp-4 text-xs whitespace-pre-line">{caption} {hashtags.join(" ")}</p>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

function Choice({ label, value, onChange, options }: { label: string; value: string; onChange: (v: string) => void; options: [string, string, string][] }) {
  return (
    <div>
      <span className="text-muted-foreground mb-1 block font-mono text-[0.625rem] tracking-wider uppercase">{label}</span>
      <div className="bg-muted/60 grid grid-cols-2 gap-0.5 rounded-lg p-0.5">
        {options.map(([v, l, hint]) => (
          <button key={v} onClick={() => onChange(v)} aria-pressed={value === v} className={cn("rounded-md px-2 py-1.5 text-xs", value === v ? "bg-background shadow-sm" : "text-muted-foreground")}>
            {l}{hint && <span className="text-muted-foreground block text-[0.625rem]">{hint}</span>}
          </button>
        ))}
      </div>
    </div>
  );
}

/** The carousel inside a generic phone, with the areas the platform's own interface usually covers. */
export function PreviewDialog({ open, onOpenChange, slides, format, fonts, images, startIndex, handle }: { open: boolean; onOpenChange: (open: boolean) => void; slides: Slide[]; format: FormatId; fonts: FontChoice; images: ImageCache; startIndex: number; handle: string }) {
  const f = FORMATS[format];
  const [urls, setUrls] = useState<string[]>([]);
  const [index, setIndex] = useState(startIndex);
  const [showUi, setShowUi] = useState(true);
  useEffect(() => {
    if (!open) return;
    let live = true;
    (async () => {
      const out: string[] = [];
      for (const s of slides) out.push((await renderSlide(s, format, fonts, images, 0.45)).canvas.toDataURL("image/jpeg", 0.86));
      if (live) setUrls(out);
    })();
    return () => { live = false; };
  }, [open, slides, format, fonts, images]);
  const box = safeBox(format);
  const pct = (v: number, of: number) => `${(v / of) * 100}%`;
  const width = f.platform === "tiktok" ? 300 : 320;
  const go = (d: number) => setIndex((i) => Math.max(0, Math.min(slides.length - 1, i + d)));
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md" onKeyDown={(e) => { if (e.key === "ArrowRight") go(1); if (e.key === "ArrowLeft") go(-1); }}>
        <DialogHeader>
          <DialogTitle>Preview on {f.platform === "tiktok" ? "TikTok" : "Instagram"}</DialogTitle>
          <DialogDescription>A generic phone, not the real app. Shaded areas are where the app&apos;s buttons and caption usually sit.</DialogDescription>
        </DialogHeader>
        <div className="flex items-center justify-center gap-2">
          <Button size="icon-sm" variant="ghost" aria-label="Previous slide" onClick={() => go(-1)} disabled={index === 0}><ChevronLeft /></Button>
          <div className="rounded-[2.2rem] border-[7px] border-neutral-900 bg-neutral-950 p-0 shadow-2xl" style={{ width }}>
            <div className="relative overflow-hidden rounded-[1.6rem] bg-black" style={{ aspectRatio: f.platform === "tiktok" ? "9 / 19.5" : "9 / 19.5" }}>
              {f.platform === "instagram" ? (
                <div className="absolute inset-x-0 top-[12%]">
                  <div className="flex items-center gap-2 px-3 py-2"><span className="bg-muted size-6 rounded-full" /><span className="text-[0.6875rem] font-medium text-white">{handle || "yourbrand"}</span></div>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {urls[index] ? <img src={urls[index]} alt={`Slide ${index + 1}`} className="w-full" style={{ aspectRatio: `${f.width} / ${f.height}` }} /> : <div className="bg-muted w-full animate-pulse" style={{ aspectRatio: `${f.width} / ${f.height}` }} />}
                  <div className="flex justify-center gap-1 py-2">{slides.map((_, i) => <span key={i} className={cn("size-1.5 rounded-full", i === index ? "bg-sky-400" : "bg-white/30")} />)}</div>
                </div>
              ) : (
                <div className="absolute inset-0 flex items-center">
                  <div className="relative w-full" style={{ aspectRatio: `${f.width} / ${f.height}` }}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    {urls[index] ? <img src={urls[index]} alt={`Slide ${index + 1}`} className="size-full" /> : <div className="bg-muted size-full animate-pulse" />}
                    {showUi && (
                      <>
                        <div className="absolute bg-black/45" style={{ right: 0, top: pct(box.y, f.height), width: pct(f.width - box.x - box.w, f.width), bottom: pct(f.height - box.y - box.h, f.height) }} />
                        <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 to-black/30" style={{ height: pct(f.height - box.y - box.h, f.height) }}>
                          <p className="px-3 pt-3 text-[0.6875rem] font-medium text-white">@{handle || "yourbrand"}</p>
                          <p className="px-3 text-[0.625rem] text-white/70">Your caption appears here</p>
                        </div>
                        <div className="absolute inset-x-0 top-0 bg-black/30" style={{ height: pct(box.y, f.height) }} />
                        <div className="absolute top-2 left-1/2 flex -translate-x-1/2 gap-1">{slides.map((_, i) => <span key={i} className={cn("h-0.5 w-4 rounded-full", i === index ? "bg-white" : "bg-white/35")} />)}</div>
                      </>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
          <Button size="icon-sm" variant="ghost" aria-label="Next slide" onClick={() => go(1)} disabled={index === slides.length - 1}><ChevronRight /></Button>
        </div>
        <div className="flex items-center justify-between text-xs">
          <span className="text-muted-foreground tabular-nums">Slide {index + 1} of {slides.length}</span>
          {f.platform === "tiktok" && <button onClick={() => setShowUi((v) => !v)} className="text-muted-foreground hover:text-foreground flex items-center gap-1"><Info className="size-3" /> {showUi ? "Hide" : "Show"} app areas</button>}
        </div>
      </DialogContent>
    </Dialog>
  );
}
