import { isHex } from "./color";
import type { Fill, ImageLayer, Layer, LayoutId, Slide, TextLayer } from "./types";

/**
 * Applying a natural-language edit. The model returns only what should change, layer by layer,
 * and this merges it in, so everything the instruction didn't mention stays exactly as it was.
 */
export type LayerChange = {
  id: string;
  text: string;
  font_size: number;
  color: string;
  weight: number;
  align: "" | "left" | "center" | "right";
  x: number;
  y: number;
  w: number;
  h: number;
  remove: boolean;
  asset_id: string;
};

export type SlideEdit = {
  summary: string;
  background: { type: "keep" | "solid" | "gradient"; color: string; color2: string };
  layers: LayerChange[];
  rewrite: { enabled: boolean; layout: LayoutId | ""; kicker: string; headline: string; body: string; bullets: string[]; cta: string };
};

const has = (n: number) => Number.isFinite(n) && n > 0;

export function applyLayerChanges(slide: Slide, edit: SlideEdit, validAssets: Set<string>): Slide {
  const byId = new Map(edit.layers.map((c) => [c.id, c]));
  const layers: Layer[] = [];
  for (const layer of slide.layers) {
    const change = byId.get(layer.id);
    if (!change) {
      layers.push(layer);
      continue;
    }
    if (change.remove) continue;
    const next: Layer = { ...layer };
    if (has(change.x) || change.x === 0) next.x = Math.max(-next.w, change.x);
    if (has(change.y) || change.y === 0) next.y = Math.max(-next.h, change.y);
    if (has(change.w)) next.w = change.w;
    if (has(change.h)) next.h = change.h;
    if (next.kind === "text") {
      const t = next as TextLayer;
      if (change.text.trim()) t.text = change.text;
      if (has(change.font_size)) t.size = Math.min(400, change.font_size);
      if (isHex(change.color)) t.color = change.color;
      if (has(change.weight)) t.weight = change.weight;
      if (change.align) t.align = change.align;
    } else if (next.kind === "shape") {
      if (isHex(change.color)) next.color = change.color;
    } else if (next.kind === "image" && change.asset_id && validAssets.has(change.asset_id)) {
      (next as ImageLayer).assetId = change.asset_id;
    }
    layers.push(next);
  }
  let background: Fill = slide.background;
  if (edit.background.type === "solid" && isHex(edit.background.color)) background = { type: "solid", color: edit.background.color };
  if (edit.background.type === "gradient" && isHex(edit.background.color) && isHex(edit.background.color2)) {
    background = { type: "gradient", from: edit.background.color, to: edit.background.color2, angle: 150 };
  }
  return syncContent({ ...slide, background, layers });
}

/** Keeps the slide's words in step with its visible text, so a later re-layout uses the edited words. */
export function syncContent(slide: Slide): Slide {
  const texts = slide.layers.filter((l): l is TextLayer => l.kind === "text");
  const by = (suffix: string) => texts.find((l) => l.id === `${slide.id}-${suffix}`)?.text;
  const series = (prefix: string) =>
    texts
      .map((l) => ({ l, m: l.id.startsWith(`${slide.id}-${prefix}-`) ? Number(l.id.slice(slide.id.length + prefix.length + 2)) : NaN }))
      .filter((x) => Number.isInteger(x.m))
      .sort((a, b) => a.m - b.m)
      .map((x) => x.l.text);
  const c = slide.content;
  const items = series("item");
  const left = series("left");
  const right = series("right");
  const bullets = items.length ? items : left.length ? left.map((l, i) => (right[i] && right[i] !== l ? `${l} | ${right[i]}` : l)) : c.bullets;
  const [lt, rt] = [by("left-title"), by("right-title")];
  const kicker = lt != null && rt != null ? `${lt} | ${rt}` : (by("kicker") ?? c.kicker);
  return { ...slide, content: { ...c, headline: by("headline") ?? c.headline, body: by("body") ?? c.body, kicker, cta: by("button") ?? c.cta, bullets } };
}

const empty = (): SlideEdit => ({ summary: "", background: { type: "keep", color: "", color2: "" }, layers: [], rewrite: { enabled: false, layout: "", kicker: "", headline: "", body: "", bullets: [], cta: "" } });

const change = (id: string, fields: Partial<LayerChange>): LayerChange => ({ id, text: "", font_size: 0, color: "", weight: 0, align: "", x: -1, y: -1, w: 0, h: 0, remove: false, asset_id: "", ...fields });

/**
 * Without an AI provider, common instructions are still handled by simple rules. Anything they
 * don't understand returns null, and the editor says so instead of pretending.
 */
export function ruleBasedEdit(slide: Slide, instruction: string, opts: { screenshotIds: string[]; selectedLayerId: string | null; base: string; text: string }): SlideEdit | null {
  const say = instruction.toLowerCase();
  const edit = empty();
  const texts = slide.layers.filter((l): l is TextLayer => l.kind === "text");
  const target = texts.find((t) => t.id === opts.selectedLayerId) ?? texts.find((t) => t.id.endsWith("-headline")) ?? texts[0];
  const notes: string[] = [];

  if (/\b(bigger|larger|increase)\b/.test(say) && target) {
    edit.layers.push(change(target.id, { font_size: Math.round(target.size * 1.2) }));
    notes.push(`made "${target.name}" larger`);
  }
  if (/\b(smaller|decrease|reduce the size)\b/.test(say) && target) {
    edit.layers.push(change(target.id, { font_size: Math.round(target.size * 0.82) }));
    notes.push(`made "${target.name}" smaller`);
  }
  if (/\b(shorter|shorten|less text|more readable|concise)\b/.test(say)) {
    for (const t of texts.filter((x) => x.id.endsWith("-body") || x.id.endsWith("-headline"))) {
      const first = t.text.split(/(?<=[.!?])\s+/)[0];
      const trimmed = first.split(" ").length > 14 ? `${first.split(" ").slice(0, 12).join(" ")}…` : first;
      if (trimmed !== t.text) edit.layers.push(change(t.id, { text: trimmed }));
    }
    notes.push("kept only the first sentence of the longer text");
  }
  if (/\b(center|centre)\b/.test(say)) {
    for (const t of texts) edit.layers.push(change(t.id, { align: "center" }));
    notes.push("centered the text");
  }
  if (/\bbold(er)?\b/.test(say) && target) {
    edit.layers.push(change(target.id, { weight: 800 }));
    notes.push(`made "${target.name}" bolder`);
  }
  if (/\b(minimal|simpler|clean|plain)\b/.test(say)) {
    edit.background = { type: "solid", color: opts.base, color2: "" };
    for (const l of slide.layers.filter((x) => x.kind === "shape" && /deco|circle|pill|dot|rule/i.test(x.id))) edit.layers.push(change(l.id, { remove: true }));
    notes.push("switched to a plain background and removed decoration");
  }
  if (/\b(screenshot|my product|real product|actual product)\b/.test(say)) {
    const shot = opts.screenshotIds[0];
    if (!shot) return { ...edit, summary: "There's no product screenshot in this project yet. Upload one, then try again." };
    edit.rewrite = { enabled: true, layout: "screenshot", kicker: slide.content.kicker, headline: slide.content.headline, body: slide.content.body, bullets: slide.content.bullets, cta: slide.content.cta };
    notes.push("switched this slide to show your product screenshot");
    edit.summary = shot;
  }
  if (!notes.length) return null;
  edit.summary = `Applied a simple rule-based change: ${notes.join(", ")}.`;
  return edit;
}
