"use client";

import { AlignCenter, AlignLeft, AlignRight, ArrowDown, ArrowUp, Bold, Circle, Copy, Eye, ImagePlus, Image as ImageIcon, Square, Trash2, Type } from "lucide-react";
import { useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { AppSelect } from "@/components/ui/app-select";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { contrast } from "@/lib/creative/color";
import { FONTS } from "@/lib/creative/fonts";
import { LAYOUTS, type BrandColors, type Fill, type ImageLayer, type Layer, type LayoutId, type ShapeLayer, type Slide, type TextLayer } from "@/lib/creative/types";
import { cn } from "@/lib/utils";
import { AssetImage, kindLabel, uploadAsset, type ClientAsset } from "./shared";

const label = "text-muted-foreground mb-1 block font-mono text-[0.625rem] tracking-wider uppercase";

function Section({ title, children, className }: { title: string; children: React.ReactNode; className?: string }) {
  return (
    <section className={cn("space-y-2.5 border-b px-4 py-3.5", className)}>
      <h3 className="text-[0.6875rem] font-semibold tracking-wide uppercase">{title}</h3>
      {children}
    </section>
  );
}

function NumberField({ name, value, onChange, min, max, step = 1 }: { name: string; value: number; onChange: (v: number) => void; min?: number; max?: number; step?: number }) {
  return (
    <label className="block">
      <span className={label}>{name}</span>
      <Input
        type="number"
        value={Number.isFinite(value) ? Math.round(value * 100) / 100 : 0}
        min={min}
        max={max}
        step={step}
        onChange={(e) => {
          const v = Number(e.target.value);
          if (Number.isFinite(v)) onChange(Math.min(max ?? Infinity, Math.max(min ?? -Infinity, v)));
        }}
        className="h-7 font-mono text-xs"
      />
    </label>
  );
}

export function ColorField({ name, value, onChange, swatches }: { name: string; value: string; onChange: (v: string) => void; swatches: string[] }) {
  const [draft, setDraft] = useState(value);
  const [prev, setPrev] = useState(value);
  if (prev !== value) {
    setPrev(value);
    setDraft(value);
  }
  return (
    <div>
      <span className={label}>{name}</span>
      <div className="flex items-center gap-1.5">
        <input type="color" value={value} onChange={(e) => onChange(e.target.value)} className="size-7 shrink-0 cursor-pointer rounded border bg-transparent" aria-label={`${name} color picker`} />
        <Input value={draft} onChange={(e) => { setDraft(e.target.value); if (/^#[0-9a-fA-F]{6}$/.test(e.target.value)) onChange(e.target.value.toLowerCase()); }} className="h-7 font-mono text-xs" aria-label={`${name} hex`} maxLength={7} />
      </div>
      <div className="mt-1.5 flex flex-wrap gap-1" aria-label="Brand colors">
        {[...new Set(swatches)].map((c) => (
          <button key={c} type="button" title={c} aria-label={`Use ${c}`} onClick={() => onChange(c)} className={cn("size-5 rounded-full border", c === value && "ring-primary ring-2 ring-offset-1 ring-offset-transparent")} style={{ background: c }} />
        ))}
      </div>
    </div>
  );
}

export function Inspector({
  slide,
  layer,
  colors,
  assets,
  onLayer,
  onSlide,
  onOrder,
  onRemoveLayer,
  onDuplicateLayer,
  onSelectLayer,
  onAdd,
  onRelayout,
  onAssetAdded,
}: {
  slide: Slide;
  layer: Layer | null;
  colors: BrandColors;
  assets: ClientAsset[];
  onLayer: (layer: Layer) => void;
  onSlide: (patch: Partial<Slide>) => void;
  onOrder: (dir: "up" | "down" | "front" | "back") => void;
  onRemoveLayer: () => void;
  onDuplicateLayer: () => void;
  onSelectLayer: (id: string | null) => void;
  onAdd: (kind: "text" | "rect" | "circle" | "image", assetId?: string) => void;
  onRelayout: (layout: LayoutId) => void;
  onAssetAdded: (asset: ClientAsset) => void;
}) {
  const swatches = [colors.primary, colors.secondary, colors.accent, colors.background, colors.text, "#ffffff", "#0b0d0a"];
  const bgColor = slide.background.type === "solid" ? slide.background.color : slide.background.type === "gradient" ? slide.background.from : slide.background.overlay;

  return (
    <div className="text-[0.8125rem]">
      {layer ? (
        <>
          <Section title={layer.name}>
            <div className="flex flex-wrap gap-1">
              <Button size="xs" variant="outline" onClick={() => onOrder("up")} aria-label="Bring forward"><ArrowUp /> Forward</Button>
              <Button size="xs" variant="outline" onClick={() => onOrder("down")} aria-label="Send backward"><ArrowDown /> Back</Button>
              <Button size="xs" variant="outline" onClick={onDuplicateLayer}><Copy /> Duplicate</Button>
              <Button size="xs" variant="destructive" onClick={onRemoveLayer}><Trash2 /> Delete</Button>
            </div>
            <div className="grid grid-cols-4 gap-1.5">
              <NumberField name="X" value={layer.x} onChange={(x) => onLayer({ ...layer, x })} />
              <NumberField name="Y" value={layer.y} onChange={(y) => onLayer({ ...layer, y })} />
              <NumberField name="W" value={layer.w} min={10} onChange={(w) => onLayer({ ...layer, w })} />
              <NumberField name="H" value={layer.h} min={10} onChange={(h) => onLayer({ ...layer, h })} />
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              <NumberField name="Rotate" value={layer.rotation} min={-180} max={180} onChange={(rotation) => onLayer({ ...layer, rotation })} />
              <NumberField name="Opacity %" value={Math.round(layer.opacity * 100)} min={5} max={100} onChange={(v) => onLayer({ ...layer, opacity: v / 100 })} />
            </div>
          </Section>
          {layer.kind === "text" && <TextProps layer={layer} onLayer={onLayer} swatches={swatches} bg={bgColor} />}
          {layer.kind === "image" && <ImageProps layer={layer} onLayer={onLayer} assets={assets} onAssetAdded={onAssetAdded} />}
          {layer.kind === "shape" && <ShapeProps layer={layer} onLayer={onLayer} swatches={swatches} />}
        </>
      ) : (
        <>
          <Section title="Slide">
            <div>
              <span className={label}>Layout</span>
              <AppSelect value={slide.layout} onChange={(v) => onRelayout(v as LayoutId)} aria-label="Layout" options={LAYOUTS.map((l) => ({ value: l.id, label: l.label }))} />
              <p className="text-muted-foreground mt-1 text-[0.6875rem] leading-snug">Changing the layout re-arranges this slide&apos;s words. Manual moves on it are reset.</p>
            </div>
          </Section>
          <BackgroundProps fill={slide.background} onChange={(background) => onSlide({ background })} swatches={swatches} assets={assets} />
          <Section title="Add">
            <div className="grid grid-cols-2 gap-1.5">
              <Button size="sm" variant="outline" onClick={() => onAdd("text")}><Type /> Text</Button>
              <Button size="sm" variant="outline" onClick={() => onAdd("rect")}><Square /> Box</Button>
              <Button size="sm" variant="outline" onClick={() => onAdd("circle")}><Circle /> Circle</Button>
              <AddImage assets={assets} onPick={(id) => onAdd("image", id)} onAssetAdded={onAssetAdded} />
            </div>
          </Section>
        </>
      )}
      <Section title="Layers" className="border-b-0">
        <ul className="space-y-px">
          {[...slide.layers].reverse().map((l) => (
            <li key={l.id}>
              <button onClick={() => onSelectLayer(l.id)} className={cn("flex w-full items-center gap-2 rounded-md px-2 py-1 text-left text-xs", layer?.id === l.id ? "bg-secondary" : "hover:bg-muted/60 text-muted-foreground")}>
                {l.kind === "text" ? <Type className="size-3" /> : l.kind === "image" ? <ImageIcon className="size-3" /> : <Square className="size-3" />}
                <span className="min-w-0 flex-1 truncate">{l.kind === "text" && l.text ? l.text : l.name}</span>
                {l.opacity < 0.3 && <Eye className="size-3 opacity-50" />}
              </button>
            </li>
          ))}
        </ul>
      </Section>
    </div>
  );
}

function TextProps({ layer, onLayer, swatches, bg }: { layer: TextLayer; onLayer: (l: Layer) => void; swatches: string[]; bg: string }) {
  const ratio = contrast(layer.color, layer.background?.color ?? bg);
  return (
    <Section title="Text">
      <Textarea value={layer.text} onChange={(e) => onLayer({ ...layer, text: e.target.value })} className="min-h-16 text-xs" aria-label="Text" maxLength={2000} />
      <div>
        <span className={label}>Font</span>
        <AppSelect value={layer.font} onChange={(font) => onLayer({ ...layer, font })} aria-label="Font" options={[{ value: "heading", label: "Brand headline font" }, { value: "body", label: "Brand body font" }, ...FONTS.map((f) => ({ value: f.id, label: f.label }))]} />
      </div>
      <div className="grid grid-cols-3 gap-1.5">
        <NumberField name="Size" value={layer.size} min={8} max={400} onChange={(size) => onLayer({ ...layer, size })} />
        <NumberField name="Line" value={layer.lineHeight} min={0.6} max={3} step={0.05} onChange={(lineHeight) => onLayer({ ...layer, lineHeight })} />
        <NumberField name="Spacing" value={layer.letterSpacing} min={-20} max={40} step={0.5} onChange={(letterSpacing) => onLayer({ ...layer, letterSpacing })} />
      </div>
      <div className="flex flex-wrap items-center gap-1">
        {([["left", AlignLeft], ["center", AlignCenter], ["right", AlignRight]] as const).map(([a, Icon]) => (
          <Button key={a} size="icon-sm" variant={layer.align === a ? "secondary" : "ghost"} aria-label={`Align ${a}`} aria-pressed={layer.align === a} onClick={() => onLayer({ ...layer, align: a })}><Icon /></Button>
        ))}
        <Button size="icon-sm" variant={layer.weight >= 700 ? "secondary" : "ghost"} aria-label="Bold" aria-pressed={layer.weight >= 700} onClick={() => onLayer({ ...layer, weight: layer.weight >= 700 ? 500 : 800 })}><Bold /></Button>
        <Button size="sm" variant={layer.uppercase ? "secondary" : "ghost"} aria-pressed={layer.uppercase} onClick={() => onLayer({ ...layer, uppercase: !layer.uppercase })}>AA</Button>
      </div>
      <ColorField name="Color" value={layer.color} onChange={(color) => onLayer({ ...layer, color })} swatches={swatches} />
      {ratio < 3 && <p className="text-amber-ink text-[0.6875rem]">Contrast is {ratio.toFixed(1)}:1, which is hard to read. Aim for 4.5:1.</p>}
      <label className="flex items-center justify-between text-xs">
        Shrink to fit its box <Switch checked={layer.fit} onCheckedChange={(fit) => onLayer({ ...layer, fit })} />
      </label>
      <label className="flex items-center justify-between text-xs">
        Highlight behind text <Switch checked={Boolean(layer.background)} onCheckedChange={(on) => onLayer({ ...layer, background: on ? { color: swatches[0], radius: 24, padX: 0, padY: 0 } : null })} />
      </label>
      {layer.background && <ColorField name="Highlight" value={layer.background.color} onChange={(color) => onLayer({ ...layer, background: { ...layer.background!, color } })} swatches={swatches} />}
    </Section>
  );
}

function ImageProps({ layer, onLayer, assets, onAssetAdded }: { layer: ImageLayer; onLayer: (l: Layer) => void; assets: ClientAsset[]; onAssetAdded: (a: ClientAsset) => void }) {
  return (
    <Section title="Image">
      <AssetGrid assets={assets} selected={layer.assetId} onPick={(assetId) => onLayer({ ...layer, assetId })} onAssetAdded={onAssetAdded} />
      <div className="grid grid-cols-2 gap-1.5">
        <div>
          <span className={label}>Frame</span>
          <AppSelect value={layer.frame} onChange={(v) => onLayer({ ...layer, frame: v as ImageLayer["frame"] })} aria-label="Frame" options={[{ value: "none", label: "None" }, { value: "phone", label: "Phone" }, { value: "browser", label: "Browser" }, { value: "card", label: "Card" }]} />
        </div>
        <div>
          <span className={label}>Fit</span>
          <AppSelect value={layer.fit} onChange={(v) => onLayer({ ...layer, fit: v as ImageLayer["fit"] })} aria-label="Fit" options={[{ value: "cover", label: "Fill" }, { value: "contain", label: "Fit inside" }]} />
        </div>
      </div>
      <NumberField name="Corner radius" value={layer.radius} min={0} max={400} onChange={(radius) => onLayer({ ...layer, radius })} />
      <label className="flex items-center justify-between text-xs">Shadow <Switch checked={layer.shadow} onCheckedChange={(shadow) => onLayer({ ...layer, shadow })} /></label>
    </Section>
  );
}

function ShapeProps({ layer, onLayer, swatches }: { layer: ShapeLayer; onLayer: (l: Layer) => void; swatches: string[] }) {
  return (
    <Section title="Shape">
      <AppSelect value={layer.shape} onChange={(v) => onLayer({ ...layer, shape: v as ShapeLayer["shape"] })} aria-label="Shape" options={[{ value: "rect", label: "Rectangle" }, { value: "pill", label: "Pill" }, { value: "circle", label: "Circle" }, { value: "line", label: "Line" }]} />
      <ColorField name="Fill" value={layer.color} onChange={(color) => onLayer({ ...layer, color })} swatches={swatches} />
      {layer.shape === "rect" && <NumberField name="Corner radius" value={layer.radius} min={0} max={1000} onChange={(radius) => onLayer({ ...layer, radius })} />}
    </Section>
  );
}

function BackgroundProps({ fill, onChange, swatches, assets }: { fill: Fill; onChange: (f: Fill) => void; swatches: string[]; assets: ClientAsset[] }) {
  const base = fill.type === "solid" ? fill.color : fill.type === "gradient" ? fill.from : fill.overlay;
  const photos = assets.filter((a) => a.kind === "photo" || a.kind === "generated");
  return (
    <Section title="Background">
      <div className="bg-muted/60 grid grid-cols-3 gap-0.5 rounded-lg p-0.5">
        {(["solid", "gradient", "image"] as const).map((t) => (
          <button
            key={t}
            onClick={() => {
              if (t === fill.type) return;
              if (t === "solid") onChange({ type: "solid", color: base });
              if (t === "gradient") onChange({ type: "gradient", from: base, to: swatches[1] === base ? swatches[2] : swatches[1], angle: 135 });
              if (t === "image") {
                if (!photos.length) return toast.error("Upload a photo first (Images tab, kind Photo). Screenshots go on slides as images, not backgrounds.");
                onChange({ type: "image", assetId: photos[0].id, overlay: base, overlayOpacity: 0.45 });
              }
            }}
            aria-pressed={fill.type === t}
            className={cn("rounded-md py-1 text-xs capitalize", fill.type === t ? "bg-background shadow-sm" : "text-muted-foreground")}
          >
            {t}
          </button>
        ))}
      </div>
      {fill.type === "solid" && <ColorField name="Color" value={fill.color} onChange={(color) => onChange({ ...fill, color })} swatches={swatches} />}
      {fill.type === "gradient" && (
        <>
          <ColorField name="From" value={fill.from} onChange={(from) => onChange({ ...fill, from })} swatches={swatches} />
          <ColorField name="To" value={fill.to} onChange={(to) => onChange({ ...fill, to })} swatches={swatches} />
          <NumberField name="Angle" value={fill.angle} min={0} max={360} onChange={(angle) => onChange({ ...fill, angle })} />
        </>
      )}
      {fill.type === "image" && (
        <>
          <div className="flex flex-wrap gap-1.5">
            {photos.map((p) => (
              <button key={p.id} onClick={() => onChange({ ...fill, assetId: p.id })} aria-label={p.description || p.name} className={cn("size-12 overflow-hidden rounded-md border", fill.assetId === p.id && "ring-primary ring-2")}>
                <AssetImage id={p.id} alt="" className="size-full" />
              </button>
            ))}
          </div>
          <ColorField name="Overlay" value={fill.overlay} onChange={(overlay) => onChange({ ...fill, overlay })} swatches={swatches} />
          <NumberField name="Overlay %" value={Math.round(fill.overlayOpacity * 100)} min={0} max={95} onChange={(v) => onChange({ ...fill, overlayOpacity: v / 100 })} />
        </>
      )}
    </Section>
  );
}

function AssetGrid({ assets, selected, onPick, onAssetAdded }: { assets: ClientAsset[]; selected?: string; onPick: (id: string) => void; onAssetAdded: (a: ClientAsset) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const usable = assets.filter((a) => a.kind !== "inspiration");
  return (
    <div>
      <div className="flex max-h-44 flex-wrap gap-1.5 overflow-y-auto">
        {usable.map((a) => (
          <button key={a.id} onClick={() => onPick(a.id)} title={`${kindLabel(a.kind)}${a.description ? `: ${a.description}` : ""}`} aria-label={`${kindLabel(a.kind)} ${a.description || a.name}`} className={cn("bg-muted size-12 overflow-hidden rounded-md border", selected === a.id && "ring-primary ring-2")}>
            <AssetImage id={a.id} alt="" className="size-full" />
          </button>
        ))}
        <input ref={input} type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" aria-label="Upload a screenshot" onChange={async (e) => {
          const file = e.target.files?.[0];
          if (!file) return;
          setBusy(true);
          const r = await uploadAsset(file, "screenshot");
          setBusy(false);
          if (r.ok) { onAssetAdded(r.asset); onPick(r.asset.id); } else toast.error(r.error);
          e.target.value = "";
        }} />
        <button onClick={() => input.current?.click()} disabled={busy} aria-label="Upload a screenshot" className="text-muted-foreground flex size-12 items-center justify-center rounded-md border border-dashed">
          <ImagePlus className="size-4" />
        </button>
      </div>
      <p className="text-muted-foreground mt-1 text-[0.6875rem] leading-snug">Your uploads only. Inspiration images are never placed on slides.</p>
    </div>
  );
}

function AddImage({ assets, onPick, onAssetAdded }: { assets: ClientAsset[]; onPick: (id: string) => void; onAssetAdded: (a: ClientAsset) => void }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button size="sm" variant="outline" onClick={() => setOpen((v) => !v)} aria-expanded={open}><ImageIcon /> Image</Button>
      {open && (
        <div className="col-span-2">
          <AssetGrid assets={assets} onPick={(id) => { onPick(id); setOpen(false); }} onAssetAdded={onAssetAdded} />
        </div>
      )}
    </>
  );
}
