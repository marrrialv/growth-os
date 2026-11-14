"use client";

import { ImageOff } from "lucide-react";
import { useState } from "react";
import { FORMATS } from "@/lib/creative/formats";
import type { AssetKind, CreativeAsset, FormatId } from "@/lib/creative/types";
import { cn } from "@/lib/utils";

export type ClientAsset = Omit<CreativeAsset, "analysis"> & { analysis: CreativeAsset["analysis"] };

export const ASSET_KINDS: { id: AssetKind; label: string; hint: string }[] = [
  { id: "screenshot", label: "Product screenshot", hint: "Your own app, site or product. Shown as-is on slides." },
  { id: "logo", label: "Logo", hint: "A PNG with a transparent background works best." },
  { id: "photo", label: "Photo", hint: "Your own photo, for backgrounds or slides." },
  { id: "inspiration", label: "Inspiration", hint: "Someone else's post. Used for style only, never copied, never shown." },
];

export const kindLabel = (kind: AssetKind) => (kind === "generated" ? "AI-generated" : ASSET_KINDS.find((k) => k.id === kind)?.label ?? kind);

/** Uploads one image. Every file is checked and re-encoded on the server. */
export async function uploadAsset(file: File, kind: AssetKind, description = ""): Promise<{ ok: true; asset: ClientAsset } | { ok: false; error: string }> {
  if (file.size > 12 * 1024 * 1024) return { ok: false, error: `${file.name} is over 12 MB.` };
  const form = new FormData();
  form.append("file", file);
  form.append("kind", kind);
  form.append("description", description);
  const response = await fetch("/api/creative/assets", { method: "POST", body: form }).catch(() => null);
  const body = await response?.json().catch(() => null);
  if (!response?.ok || !body?.asset) return { ok: false, error: body?.error ?? "The upload failed. Please try again." };
  return { ok: true, asset: body.asset };
}

export function AssetImage({ id, alt, className }: { id: string; alt: string; className?: string }) {
  const [failed, setFailed] = useState(false);
  if (failed) return <span className={cn("bg-muted text-muted-foreground flex items-center justify-center", className)}><ImageOff className="size-4" /></span>;
  // Private, auth-checked images: next/image would cache them through the optimizer, so a plain img.
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={`/api/creative/assets/${id}`} alt={alt} loading="lazy" onError={() => setFailed(true)} className={cn("object-cover", className)} />;
}

export function FormatBadge({ format, className }: { format: FormatId; className?: string }) {
  const f = FORMATS[format];
  return <span className={cn("bg-muted text-muted-foreground inline-flex rounded-md px-1.5 py-0.5 font-mono text-[0.625rem] tracking-wide uppercase", className)}>{f.short}</span>;
}

/** The slide's shape at a glance, for formats that haven't rendered a thumbnail yet. */
export function aspect(format: FormatId) {
  const f = FORMATS[format];
  return `${f.width} / ${f.height}`;
}
