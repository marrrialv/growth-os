import { contrast } from "./color";
import { FORMATS, safeBox } from "./formats";
import type { FormatId, Slide, TextLayer } from "./types";

export type Check = { slide: number; level: "error" | "warning"; message: string; layerId?: string };

/** Effective size after shrink-to-fit is measured in the browser, so callers pass it in. */
export type MeasuredSizes = Record<string, number>;

/** The color actually behind a text layer: the topmost solid shape under its center, else the slide. */
function colorBehind(slide: Slide, t: TextLayer) {
  if (t.background) return t.background.color;
  const cx = t.x + t.w / 2;
  const cy = t.y + Math.min(t.h, t.size * 1.2) / 2;
  const below = slide.layers.slice(0, slide.layers.indexOf(t)).reverse();
  for (const l of below) {
    if (l.kind === "shape" && l.shape !== "line" && l.opacity > 0.8 && cx >= l.x && cx <= l.x + l.w && cy >= l.y && cy <= l.y + l.h) return l.color;
  }
  return bgColor(slide);
}

const bgColor = (slide: Slide) => (slide.background.type === "solid" ? slide.background.color : slide.background.type === "gradient" ? slide.background.from : slide.background.overlay);

/**
 * Checks before export: text outside the platform's safe area, text too small to read on a phone,
 * low contrast, empty slides, and images too small for the space they fill.
 */
export function preflight(slides: Slide[], format: FormatId, opts: { measured?: MeasuredSizes; imageSizes?: Record<string, { width: number; height: number }> } = {}): Check[] {
  const f = FORMATS[format];
  const box = safeBox(format);
  const out: Check[] = [];
  if (slides.length < f.minSlides) out.push({ slide: 0, level: "warning", message: `${f.short} carousels need at least ${f.minSlides} slides.` });
  if (slides.length > f.maxSlides) out.push({ slide: 0, level: "error", message: `${f.short} allows up to ${f.maxSlides} slides. This one has ${slides.length}.` });
  slides.forEach((slide, i) => {
    const n = i + 1;
    const texts = slide.layers.filter((l): l is TextLayer => l.kind === "text" && l.text.trim() !== "");
    if (!texts.length && !slide.layers.some((l) => l.kind === "image")) out.push({ slide: n, level: "warning", message: "This slide is empty." });
    for (const t of texts) {
      const right = t.x + t.w;
      const bottom = t.y + t.h;
      const tolerance = 4;
      if (t.x < box.x - tolerance || t.y < box.y - tolerance || right > box.x + box.w + tolerance || bottom > box.y + box.h + tolerance) {
        out.push({ slide: n, level: "warning", layerId: t.id, message: `"${t.name}" is outside the safe area, so ${f.platform === "tiktok" ? "TikTok's buttons or caption" : "the app's interface"} may cover it.` });
      }
      const size = opts.measured?.[t.id] ?? t.size;
      if (size < f.minTextSize) out.push({ slide: n, level: "warning", layerId: t.id, message: `"${t.name}" is ${Math.round(size)}px, which is hard to read on a phone. Aim for at least ${f.minTextSize}px.` });
      const behind = colorBehind(slide, t);
      const ratio = contrast(t.color, behind);
      if (ratio < 3) out.push({ slide: n, level: ratio < 2 ? "error" : "warning", layerId: t.id, message: `"${t.name}" has low contrast (${ratio.toFixed(1)}:1). Use a darker or lighter color.` });
    }
    for (const l of slide.layers) {
      if (l.kind !== "image") continue;
      const size = opts.imageSizes?.[l.assetId];
      if (size && (size.width < l.w * 0.7 || size.height < l.h * 0.7) && l.frame !== "phone") {
        out.push({ slide: n, level: "warning", layerId: l.id, message: `"${l.name}" is ${size.width}×${size.height}, smaller than the space it fills, so it may look blurry.` });
      }
    }
  });
  return out;
}
