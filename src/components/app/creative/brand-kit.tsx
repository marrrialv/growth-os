"use client";

import { Check, ImagePlus, Pencil, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { AppSelect } from "@/components/ui/app-select";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { deleteBrandKit, saveBrandKit } from "@/lib/actions/creative";
import { contrast } from "@/lib/creative/color";
import { FONTS, fontById } from "@/lib/creative/fonts";
import { DEFAULT_COLORS, type BrandColors, type BrandKit } from "@/lib/creative/types";
import { cn } from "@/lib/utils";
import { ConfirmDialog, Field, toastAction } from "../primitives";
import { AssetImage, uploadAsset, type ClientAsset } from "./shared";

const COLOR_FIELDS: { key: keyof BrandColors; label: string; hint: string }[] = [
  { key: "primary", label: "Primary", hint: "Your main brand color" },
  { key: "secondary", label: "Secondary", hint: "Often a dark or neutral" },
  { key: "accent", label: "Accent", hint: "For highlights and buttons" },
  { key: "background", label: "Background", hint: "For light slides" },
  { key: "text", label: "Text", hint: "For text on light slides" },
];

export const fontPreview = (id: string) => ({ fontFamily: `var(${fontById(id).cssVar}), ${fontById(id).fallback}` });

export function BrandKitCard({ kit, onEdit }: { kit: BrandKit; onEdit?: () => void }) {
  const c = { ...DEFAULT_COLORS, ...kit.colors };
  return (
    <li className="panel overflow-hidden">
      <div className="flex h-24 items-end justify-between p-4" style={{ background: c.primary }}>
        <span className="text-2xl leading-none font-bold" style={{ ...fontPreview(kit.heading_font), color: contrast(c.primary, c.secondary) > 3 ? c.secondary : "#ffffff" }}>
          Aa
        </span>
        {kit.logo_asset_id && <AssetImage id={kit.logo_asset_id} alt="Logo" className="h-10 w-auto max-w-24 object-contain" />}
      </div>
      <div className="space-y-2 p-4">
        <div className="flex items-center justify-between gap-2">
          <p className="truncate text-[0.8125rem] font-medium">{kit.name}</p>
          {kit.is_default && <span className="bg-forest-soft text-forest-ink rounded-md px-1.5 py-0.5 text-[0.625rem] font-medium">Default</span>}
        </div>
        <div className="flex gap-1">{COLOR_FIELDS.map((f) => <span key={f.key} title={`${f.label} ${c[f.key]}`} className="h-5 flex-1 rounded border" style={{ background: c[f.key] }} />)}</div>
        <p className="text-muted-foreground text-xs">{fontById(kit.heading_font).label} / {fontById(kit.body_font).label} · {kit.visual_style}</p>
        {onEdit && <Button size="sm" variant="outline" onClick={onEdit}><Pencil /> Edit</Button>}
      </div>
    </li>
  );
}

export function BrandKitDialog({ kit, assets, onClose, onSaved }: { kit: BrandKit | null; assets: ClientAsset[]; onClose: () => void; onSaved?: (id: string) => void }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [confirm, setConfirm] = useState(false);
  const [logos, setLogos] = useState(assets.filter((a) => a.kind === "logo"));
  const fileInput = useRef<HTMLInputElement>(null);
  const [form, setForm] = useState({
    name: kit?.name ?? "My brand",
    logo_asset_id: kit?.logo_asset_id ?? null,
    colors: { ...DEFAULT_COLORS, ...(kit?.colors ?? {}) },
    heading_font: kit?.heading_font ?? "bricolage",
    body_font: kit?.body_font ?? "geist",
    visual_style: kit?.visual_style ?? "bold",
    background_pref: kit?.background_pref ?? "solid",
    image_pref: kit?.image_pref ?? "screenshots",
    guidelines: kit?.guidelines ?? "",
    is_default: kit?.is_default ?? false,
  });
  const set = <K extends keyof typeof form>(key: K, value: (typeof form)[K]) => setForm((f) => ({ ...f, [key]: value }));
  const textContrast = contrast(form.colors.text, form.colors.background);
  const fontOptions = FONTS.map((f) => ({ value: f.id, label: f.label }));

  const uploadLogo = async (file: File | undefined) => {
    if (!file) return;
    const result = await uploadAsset(file, "logo", `${form.name} logo`);
    if (!result.ok) return toast.error(result.error);
    setLogos((l) => [result.asset, ...l]);
    set("logo_asset_id", result.asset.id);
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader><DialogTitle>{kit ? "Edit brand kit" : "New brand kit"}</DialogTitle></DialogHeader>
        <form
          className="space-y-5"
          onSubmit={(e) => {
            e.preventDefault();
            start(async () => {
              const r = await toastAction(saveBrandKit(kit?.id ?? null, form), "Brand kit saved");
              if (r.data) {
                onSaved?.(r.data.id);
                router.refresh();
                onClose();
              }
            });
          }}
        >
          <Field label="Name" htmlFor="kit-name"><Input id="kit-name" value={form.name} onChange={(e) => set("name", e.target.value)} maxLength={80} required /></Field>

          <div className="space-y-1.5">
            <p className="text-[0.8125rem] font-medium">Logo</p>
            <div className="flex flex-wrap items-center gap-2">
              <button type="button" onClick={() => set("logo_asset_id", null)} className={cn("text-muted-foreground flex h-14 w-20 items-center justify-center rounded-lg border text-xs", !form.logo_asset_id && "ring-primary ring-2")}>None</button>
              {logos.map((l) => (
                <button key={l.id} type="button" onClick={() => set("logo_asset_id", l.id)} aria-label={`Use ${l.name}`} className={cn("bg-muted relative flex h-14 w-20 items-center justify-center overflow-hidden rounded-lg border p-1.5", form.logo_asset_id === l.id && "ring-primary ring-2")}>
                  <AssetImage id={l.id} alt={l.name} className="max-h-full max-w-full object-contain" />
                  {form.logo_asset_id === l.id && <Check className="bg-primary text-primary-foreground absolute top-1 right-1 size-3.5 rounded-full p-0.5" />}
                </button>
              ))}
              <input ref={fileInput} type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" onChange={(e) => uploadLogo(e.target.files?.[0])} aria-label="Upload a logo" />
              <Button type="button" variant="outline" onClick={() => fileInput.current?.click()}><ImagePlus /> Upload logo</Button>
            </div>
          </div>

          <div className="space-y-1.5">
            <p className="text-[0.8125rem] font-medium">Colors</p>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
              {COLOR_FIELDS.map((f) => (
                <label key={f.key} className="space-y-1">
                  <span className="flex items-center gap-2">
                    <input type="color" value={form.colors[f.key]} onChange={(e) => set("colors", { ...form.colors, [f.key]: e.target.value })} className="size-8 cursor-pointer rounded-md border bg-transparent" aria-label={`${f.label} color`} />
                    <Input value={form.colors[f.key]} onChange={(e) => set("colors", { ...form.colors, [f.key]: e.target.value })} className="h-8 font-mono text-xs" aria-label={`${f.label} hex`} maxLength={7} />
                  </span>
                  <span className="block text-xs font-medium">{f.label}</span>
                  <span className="text-muted-foreground block text-[0.6875rem] leading-tight">{f.hint}</span>
                </label>
              ))}
            </div>
            {textContrast < 4.5 && <p className="text-amber-ink text-xs">Text on your background color has a contrast of {textContrast.toFixed(1)}:1. Aim for 4.5:1 or more so slides are easy to read.</p>}
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Headline font">
              <AppSelect value={form.heading_font} onChange={(v) => set("heading_font", v)} options={fontOptions} aria-label="Headline font" />
              <p className="truncate pt-1 text-2xl" style={fontPreview(form.heading_font)}>Get paid on time</p>
            </Field>
            <Field label="Body font">
              <AppSelect value={form.body_font} onChange={(v) => set("body_font", v)} options={fontOptions} aria-label="Body font" />
              <p className="truncate pt-1 text-sm" style={fontPreview(form.body_font)}>Reminders that clients actually read.</p>
            </Field>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Visual style">
              <AppSelect value={form.visual_style} onChange={(v) => set("visual_style", v as BrandKit["visual_style"])} aria-label="Visual style" options={["bold", "minimal", "editorial", "playful", "premium", "technical"].map((v) => ({ value: v, label: v[0].toUpperCase() + v.slice(1) }))} />
            </Field>
            <Field label="Backgrounds">
              <AppSelect value={form.background_pref} onChange={(v) => set("background_pref", v as BrandKit["background_pref"])} aria-label="Backgrounds" options={[{ value: "solid", label: "Solid colors" }, { value: "gradient", label: "Gradients" }, { value: "image", label: "Images" }, { value: "pattern", label: "Shapes and patterns" }]} />
            </Field>
            <Field label="Imagery">
              <AppSelect value={form.image_pref} onChange={(v) => set("image_pref", v as BrandKit["image_pref"])} aria-label="Imagery" options={[{ value: "screenshots", label: "Product screenshots" }, { value: "photos", label: "Photos" }, { value: "illustrations", label: "Illustrations" }, { value: "none", label: "Type only" }]} />
            </Field>
          </div>

          <Field label="Guidelines" htmlFor="kit-guidelines" hint="Anything a designer should know: words you use, things to avoid, how your product should be shown.">
            <Textarea id="kit-guidelines" value={form.guidelines} onChange={(e) => set("guidelines", e.target.value)} maxLength={3000} className="min-h-20" />
          </Field>

          <label className="flex items-center gap-2 text-[0.8125rem]">
            <Switch checked={form.is_default} onCheckedChange={(v) => set("is_default", v)} /> Use for new projects by default
          </label>

          <DialogFooter className="gap-2">
            {kit && <Button type="button" variant="destructive" className="mr-auto" onClick={() => setConfirm(true)}><Trash2 /> Delete</Button>}
            <Button type="button" variant="ghost" onClick={onClose}>Cancel</Button>
            <Button type="submit" disabled={pending}>{pending ? "Saving…" : "Save brand kit"}</Button>
          </DialogFooter>
        </form>
        {kit && <ConfirmDialog open={confirm} onOpenChange={setConfirm} title={`Delete "${kit.name}"?`} body="Projects using it keep their current design and switch to your default kit for anything new." onConfirm={async () => { await toastAction(deleteBrandKit(kit.id), "Deleted"); router.refresh(); onClose(); }} />}
      </DialogContent>
    </Dialog>
  );
}
