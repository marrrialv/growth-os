import { contrast, isHex, mix, readableOn } from "./color";
import { FORMATS, safeBox } from "./formats";
import type { AssetKind, BrandColors, Fill, FormatId, ImageLayer, Layer, LayoutId, ShapeLayer, Slide, SlideContent, SlideRole, TextLayer, ThemeId } from "./types";
import { DEFAULT_COLORS } from "./types";

/**
 * The layout engine: turns what a slide says into editable layers. Pure and isomorphic, so the
 * server can compose AI output and the browser can re-compose for another format.
 *
 * Rules it keeps: everything important sits inside the platform's safe area; a layout that needs
 * an image falls back to a text layout when no real image exists, so screenshots are never invented;
 * generated images are only used as backgrounds, never framed as a product.
 */

export type ComposeBrand = { colors: BrandColors; logoAssetId: string | null; handle: string };
export type AssetInfo = Record<string, { kind: AssetKind; width: number; height: number }>;

let counter = 0;
export const uid = () => (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `id-${Date.now()}-${counter++}`);

type Palette = { bg: Fill; base: string; text: string; muted: string; accent: string; accentText: string; deco: string; surface: string };

function safeColors(colors: Partial<BrandColors>): BrandColors {
  const pick = (key: keyof BrandColors) => (colors[key] && isHex(colors[key]!) ? colors[key]! : DEFAULT_COLORS[key]);
  return { primary: pick("primary"), secondary: pick("secondary"), accent: pick("accent"), background: pick("background"), text: pick("text") };
}

/**
 * Colors for one slide. Themes alternate backgrounds across a carousel so it has rhythm:
 * the opening and closing slides are the boldest, the middle ones calmer and easier to read.
 */
export function slidePalette(theme: ThemeId, rawColors: Partial<BrandColors>, index: number, total: number): Palette {
  const c = safeColors(rawColors);
  const edge = index === 0 || index === total - 1;
  const darkBase = mix(c.secondary, "#05070a", 0.55);
  const build = (base: string, bg: Fill, accent: string): Palette => {
    const text = readableOn(base, c.text && contrast(base, c.text) > 4.5 ? c.text : "#10160a", "#ffffff");
    const usableAccent = contrast(base, accent) >= 2.2 ? accent : text;
    return { bg, base, text, muted: mix(text, base, 0.38), accent: usableAccent, accentText: readableOn(usableAccent), deco: mix(base, usableAccent, 0.22), surface: mix(base, text, 0.07) };
  };
  switch (theme) {
    case "brand-bold": {
      const base = edge ? c.primary : index % 2 ? c.background : mix(c.background, c.primary, 0.12);
      return build(base, { type: "solid", color: base }, edge ? c.secondary : c.primary);
    }
    case "light-editorial": {
      const base = index % 3 === 2 ? mix(c.background, c.primary, 0.1) : c.background;
      return build(base, { type: "solid", color: base }, c.primary);
    }
    case "dark-premium": {
      const to = mix(darkBase, c.primary, 0.12);
      return build(darkBase, { type: "gradient", from: darkBase, to, angle: 160 }, c.primary);
    }
    case "gradient-pop": {
      if (edge) return build(c.primary, { type: "gradient", from: c.primary, to: c.accent, angle: 135 }, c.secondary);
      return build(c.background, { type: "solid", color: c.background }, c.primary);
    }
    case "minimal-mono":
    default:
      return build("#ffffff", { type: "solid", color: "#ffffff" }, c.primary);
  }
}

const text = (props: Partial<TextLayer> & Pick<TextLayer, "id" | "name" | "x" | "y" | "w" | "h" | "text">): TextLayer => ({
  kind: "text",
  rotation: 0,
  opacity: 1,
  font: "heading",
  size: 64,
  weight: 700,
  color: "#10160a",
  align: "left",
  lineHeight: 1.08,
  letterSpacing: 0,
  uppercase: false,
  fit: true,
  background: null,
  ...props,
});

const shape = (props: Partial<ShapeLayer> & Pick<ShapeLayer, "id" | "name" | "x" | "y" | "w" | "h" | "color">): ShapeLayer => ({
  kind: "shape",
  rotation: 0,
  opacity: 1,
  shape: "rect",
  radius: 0,
  ...props,
});

const image = (props: Partial<ImageLayer> & Pick<ImageLayer, "id" | "name" | "x" | "y" | "w" | "h" | "assetId">): ImageLayer => ({
  kind: "image",
  rotation: 0,
  opacity: 1,
  fit: "cover",
  radius: 28,
  frame: "card",
  shadow: true,
  ...props,
});

type Ctx = {
  slideId: string;
  format: FormatId;
  W: number;
  H: number;
  S: { x: number; y: number; w: number; h: number };
  p: Palette;
  theme: ThemeId;
  index: number;
  total: number;
  brand: ComposeBrand;
  min: number;
};

const L = (ctx: Ctx, name: string) => `${ctx.slideId}-${name}`;

/** Decoration that changes by theme and position, so slides in one carousel don't all look alike. */
function decorations(ctx: Ctx): Layer[] {
  const { W, H, p, theme, index } = ctx;
  const side = index % 2 === 0;
  switch (theme) {
    case "brand-bold":
      return [shape({ id: L(ctx, "deco"), name: "Circle", shape: "circle", color: p.deco, opacity: 0.55, x: side ? W * 0.58 : -W * 0.22, y: side ? -H * 0.12 : H * 0.62, w: W * 0.64, h: W * 0.64 })];
    case "gradient-pop":
      return [shape({ id: L(ctx, "deco"), name: "Pill", shape: "pill", color: p.deco, opacity: 0.6, x: side ? W * 0.62 : -W * 0.08, y: side ? H * 0.06 : H * 0.84, w: W * 0.46, h: 120, rotation: side ? -12 : 10 })];
    case "dark-premium":
      return [shape({ id: L(ctx, "deco"), name: "Glow line", color: p.accent, opacity: 0.85, x: ctx.S.x, y: ctx.S.y - 28, w: 120, h: 6, radius: 3 })];
    case "light-editorial":
      return [shape({ id: L(ctx, "deco"), name: "Rule", color: p.text, opacity: 0.85, x: ctx.S.x, y: ctx.S.y + ctx.S.h - 2, w: ctx.S.w, h: 2 })];
    default:
      return [shape({ id: L(ctx, "deco"), name: "Dot", shape: "circle", color: p.accent, x: ctx.S.x, y: ctx.S.y - 40, w: 22, h: 22 })];
  }
}

function pageNumber(ctx: Ctx): Layer[] {
  if (ctx.index === 0 || ctx.total < 3) return [];
  return [text({ id: L(ctx, "page"), name: "Page number", text: `${ctx.index + 1}/${ctx.total}`, font: "body", weight: 500, size: ctx.min, color: ctx.p.muted, x: ctx.S.x + ctx.S.w - 160, y: ctx.S.y, w: 160, h: 44, align: "right", fit: false })];
}

function kickerLayer(ctx: Ctx, kicker: string, y: number, align: TextLayer["align"] = "left"): Layer[] {
  if (!kicker.trim()) return [];
  return [text({ id: L(ctx, "kicker"), name: "Kicker", text: kicker, font: "body", weight: 600, size: Math.max(30, ctx.min), uppercase: true, letterSpacing: 3, color: contrast(ctx.p.accent, ctx.p.base) >= 4.5 ? ctx.p.accent : ctx.p.text, x: ctx.S.x, y, w: ctx.S.w, h: 60, align, lineHeight: 1.2 })];
}

function logoLayer(ctx: Ctx, x: number, y: number, size = 96): Layer[] {
  if (!ctx.brand.logoAssetId) return [];
  return [image({ id: L(ctx, "logo"), name: "Logo", assetId: ctx.brand.logoAssetId, x, y, w: size, h: size, fit: "contain", radius: 0, frame: "none", shadow: false })];
}

function screenshotLayer(ctx: Ctx, assetId: string, box: { x: number; y: number; w: number; h: number }, assets: AssetInfo): Layer {
  const info = assets[assetId];
  const tall = info ? info.height / Math.max(1, info.width) > 1.35 : false;
  if (tall) {
    // A phone-shaped screenshot goes in a phone frame sized to its real proportions.
    const ratio = info.height / info.width;
    let h = box.h;
    let w = h / ratio + 36;
    if (w > box.w) {
      w = box.w;
      h = (w - 36) * ratio;
    }
    return image({ id: L(ctx, "image"), name: "Product screenshot", assetId, frame: "phone", fit: "cover", radius: 56, x: box.x + (box.w - w) / 2, y: box.y + (box.h - h) / 2, w, h });
  }
  return image({ id: L(ctx, "image"), name: "Product screenshot", assetId, frame: "browser", fit: "contain", radius: 22, x: box.x, y: box.y, w: box.w, h: box.h });
}

function cover(ctx: Ctx, c: SlideContent, assets: AssetInfo): Layer[] {
  const { S, p, W } = ctx;
  const hasImage = Boolean(c.imageAssetId && assets[c.imageAssetId] && assets[c.imageAssetId].kind !== "generated");
  const headlineH = hasImage ? S.h * 0.42 : S.h * 0.62;
  return [
    ...decorations(ctx),
    ...logoLayer(ctx, S.x, S.y, 88),
    ...kickerLayer(ctx, c.kicker, S.y + (ctx.brand.logoAssetId ? 130 : 0)),
    text({ id: L(ctx, "headline"), name: "Headline", text: c.headline, size: Math.round(W * 0.115), lineHeight: 1.02, letterSpacing: -2, color: p.text, x: S.x, y: S.y + (ctx.brand.logoAssetId ? 200 : 80), w: S.w, h: headlineH }),
    ...(c.body ? [text({ id: L(ctx, "body"), name: "Body", text: c.body, font: "body", weight: 500, size: Math.max(40, ctx.min + 10), lineHeight: 1.3, color: p.muted, x: S.x, y: S.y + (ctx.brand.logoAssetId ? 200 : 80) + headlineH + 24, w: S.w * 0.9, h: hasImage ? 120 : S.h * 0.2 })] : []),
    ...(hasImage ? [screenshotLayer(ctx, c.imageAssetId, { x: S.x, y: S.y + S.h * 0.6, w: S.w, h: S.h * 0.4 }, assets)] : []),
  ];
}

function statement(ctx: Ctx, c: SlideContent): Layer[] {
  const { S, p, W } = ctx;
  const centered = ctx.theme === "minimal-mono" || ctx.theme === "gradient-pop";
  const align = centered ? "center" : "left";
  return [
    ...decorations(ctx),
    ...pageNumber(ctx),
    ...kickerLayer(ctx, c.kicker, S.y + S.h * 0.18, align),
    text({ id: L(ctx, "headline"), name: "Headline", text: c.headline, size: Math.round(W * 0.088), lineHeight: 1.06, letterSpacing: -1, color: p.text, align, x: S.x, y: S.y + S.h * 0.18 + 80, w: S.w, h: S.h * 0.42 }),
    ...(c.body ? [text({ id: L(ctx, "body"), name: "Body", text: c.body, font: "body", weight: 500, size: Math.max(40, ctx.min + 10), lineHeight: 1.35, color: p.muted, align, x: S.x, y: S.y + S.h * 0.66, w: S.w, h: S.h * 0.3 })] : []),
  ];
}

function numbered(ctx: Ctx, c: SlideContent, n: number): Layer[] {
  const { S, p, W } = ctx;
  return [
    ...decorations(ctx),
    ...pageNumber(ctx),
    text({ id: L(ctx, "number"), name: "Number", text: String(n).padStart(2, "0"), size: Math.round(W * 0.2), lineHeight: 1, letterSpacing: -6, color: p.accent, x: S.x, y: S.y + 20, w: S.w * 0.6, h: W * 0.22, fit: false }),
    // Without supporting text, the point itself carries the slide, so it gets the room.
    text({ id: L(ctx, "headline"), name: "Headline", text: c.headline, size: Math.round(W * (c.body ? 0.07 : 0.088)), lineHeight: 1.06, letterSpacing: -1, color: p.text, x: S.x, y: S.y + W * 0.26, w: S.w, h: c.body ? S.h * 0.3 : S.h * 0.55 }),
    ...(c.body ? [text({ id: L(ctx, "body"), name: "Body", text: c.body, font: "body", weight: 500, size: Math.max(40, ctx.min + 10), lineHeight: 1.36, color: p.muted, x: S.x, y: S.y + W * 0.26 + S.h * 0.32, w: S.w, h: S.h - (W * 0.26 + S.h * 0.32) })] : []),
  ];
}

function list(ctx: Ctx, c: SlideContent): Layer[] {
  const { S, p, W } = ctx;
  const items = c.bullets.length ? c.bullets.slice(0, 5) : c.body.split(/\n+/).filter(Boolean).slice(0, 5);
  const top = S.y + 60 + S.h * 0.22;
  const rowH = (S.y + S.h - top) / Math.max(items.length, 3);
  return [
    ...decorations(ctx),
    ...pageNumber(ctx),
    ...kickerLayer(ctx, c.kicker, S.y),
    text({ id: L(ctx, "headline"), name: "Headline", text: c.headline, size: Math.round(W * 0.066), lineHeight: 1.08, letterSpacing: -1, color: p.text, x: S.x, y: S.y + 60, w: S.w, h: S.h * 0.2 }),
    ...items.flatMap((item, i): Layer[] => [
      shape({ id: L(ctx, `bullet-${i}`), name: `Marker ${i + 1}`, shape: "circle", color: p.accent, x: S.x, y: top + i * rowH + 14, w: 26, h: 26 }),
      text({ id: L(ctx, `item-${i}`), name: `Item ${i + 1}`, text: item, font: "body", weight: 500, size: Math.max(40, ctx.min + 10), lineHeight: 1.3, color: p.text, x: S.x + 56, y: top + i * rowH, w: S.w - 56, h: rowH - 18 }),
    ]),
  ];
}

function screenshot(ctx: Ctx, c: SlideContent, assets: AssetInfo): Layer[] {
  const { S, p, W } = ctx;
  const headH = c.body ? S.h * 0.27 : S.h * 0.2;
  return [
    ...decorations(ctx),
    ...pageNumber(ctx),
    ...kickerLayer(ctx, c.kicker, S.y),
    text({ id: L(ctx, "headline"), name: "Headline", text: c.headline, size: Math.round(W * 0.062), lineHeight: 1.08, letterSpacing: -1, color: p.text, x: S.x, y: S.y + 60, w: S.w, h: c.body ? headH * 0.6 : headH }),
    ...(c.body ? [text({ id: L(ctx, "body"), name: "Body", text: c.body, font: "body", weight: 500, size: Math.max(36, ctx.min + 6), lineHeight: 1.3, color: p.muted, x: S.x, y: S.y + 60 + headH * 0.62, w: S.w, h: headH * 0.4 })] : []),
    screenshotLayer(ctx, c.imageAssetId, { x: S.x, y: S.y + 60 + headH + 30, w: S.w, h: S.h - headH - 90 }, assets),
  ];
}

function split(ctx: Ctx, c: SlideContent, assets: AssetInfo): Layer[] {
  const { S, p, W, H } = ctx;
  const imageFirst = ctx.index % 2 === 1;
  const imgH = S.h * 0.5;
  const imgY = imageFirst ? S.y : S.y + S.h - imgH;
  const textY = imageFirst ? S.y + imgH + 40 : S.y;
  const info = assets[c.imageAssetId];
  const isPhoto = info?.kind === "photo";
  return [
    ...decorations(ctx),
    ...pageNumber(ctx),
    isPhoto
      ? image({ id: L(ctx, "image"), name: "Photo", assetId: c.imageAssetId, x: S.x, y: imgY, w: S.w, h: imgH, radius: 32, frame: "none", shadow: false })
      : screenshotLayer(ctx, c.imageAssetId, { x: S.x, y: imgY, w: S.w, h: imgH }, assets),
    text({ id: L(ctx, "headline"), name: "Headline", text: c.headline, size: Math.round(W * 0.064), lineHeight: 1.08, letterSpacing: -1, color: p.text, x: S.x, y: textY, w: S.w, h: S.h * 0.22 }),
    ...(c.body ? [text({ id: L(ctx, "body"), name: "Body", text: c.body, font: "body", weight: 500, size: Math.max(36, ctx.min + 6), lineHeight: 1.32, color: p.muted, x: S.x, y: textY + S.h * 0.23, w: S.w, h: Math.min(S.h * 0.22, H) })] : []),
  ];
}

function comparison(ctx: Ctx, c: SlideContent): Layer[] {
  const { S, p, W } = ctx;
  // Bullets are "before | after" pairs. Lines without a divider go on both sides as written.
  const pairs = (c.bullets.length ? c.bullets : c.body.split(/\n+/)).filter(Boolean).slice(0, 4).map((b) => {
    const [a, after] = b.split("|").map((s) => s.trim());
    return [a, after ?? ""];
  });
  const [leftTitle, rightTitle] = (c.kicker || "Before | After").split("|").map((s) => s.trim());
  const colW = (S.w - 28) / 2;
  const top = S.y + S.h * 0.26;
  const boxH = S.y + S.h - top;
  const rowH = (boxH - 110) / Math.max(pairs.length, 3);
  return [
    ...pageNumber(ctx),
    text({ id: L(ctx, "headline"), name: "Headline", text: c.headline, size: Math.round(W * 0.064), lineHeight: 1.08, letterSpacing: -1, color: p.text, x: S.x, y: S.y + 30, w: S.w, h: S.h * 0.2 }),
    shape({ id: L(ctx, "left-box"), name: "Left panel", color: p.surface, x: S.x, y: top, w: colW, h: boxH, radius: 28 }),
    shape({ id: L(ctx, "right-box"), name: "Right panel", color: p.accent, x: S.x + colW + 28, y: top, w: colW, h: boxH, radius: 28 }),
    text({ id: L(ctx, "left-title"), name: "Left title", text: leftTitle || "Before", font: "body", weight: 700, size: Math.max(32, ctx.min + 2), uppercase: true, letterSpacing: 2, color: p.muted, x: S.x + 32, y: top + 32, w: colW - 64, h: 50 }),
    text({ id: L(ctx, "right-title"), name: "Right title", text: rightTitle || "After", font: "body", weight: 700, size: Math.max(32, ctx.min + 2), uppercase: true, letterSpacing: 2, color: p.accentText, x: S.x + colW + 60, y: top + 32, w: colW - 64, h: 50 }),
    ...pairs.flatMap(([before, after], i): Layer[] => [
      text({ id: L(ctx, `left-${i}`), name: `Before ${i + 1}`, text: before, font: "body", weight: 500, size: Math.max(34, ctx.min + 4), lineHeight: 1.25, color: p.text, x: S.x + 32, y: top + 110 + i * rowH, w: colW - 64, h: rowH - 16 }),
      text({ id: L(ctx, `right-${i}`), name: `After ${i + 1}`, text: after || before, font: "body", weight: 600, size: Math.max(34, ctx.min + 4), lineHeight: 1.25, color: p.accentText, x: S.x + colW + 60, y: top + 110 + i * rowH, w: colW - 64, h: rowH - 16 }),
    ]),
  ];
}

function cta(ctx: Ctx, c: SlideContent): Layer[] {
  const { S, p, W } = ctx;
  const centerY = S.y + S.h * 0.18;
  const btnText = c.cta || "Learn more";
  const btnW = Math.min(S.w, 80 + btnText.length * 26);
  return [
    ...decorations(ctx),
    ...logoLayer(ctx, S.x + (S.w - 120) / 2, centerY - 150, 120),
    text({ id: L(ctx, "headline"), name: "Headline", text: c.headline, size: Math.round(W * 0.09), lineHeight: 1.04, letterSpacing: -2, color: p.text, align: "center", x: S.x, y: centerY, w: S.w, h: S.h * 0.36 }),
    ...(c.body ? [text({ id: L(ctx, "body"), name: "Body", text: c.body, font: "body", weight: 500, size: Math.max(40, ctx.min + 10), lineHeight: 1.32, color: p.muted, align: "center", x: S.x, y: centerY + S.h * 0.38, w: S.w, h: S.h * 0.18 })] : []),
    text({ id: L(ctx, "button"), name: "Button", text: btnText, font: "body", weight: 700, size: Math.max(38, ctx.min + 8), color: p.accentText, align: "center", lineHeight: 1.1, x: S.x + (S.w - btnW) / 2, y: centerY + S.h * 0.6, w: btnW, h: 110, background: { color: p.accent, radius: 60, padX: 0, padY: 0 }, fit: true }),
    ...(ctx.brand.handle ? [text({ id: L(ctx, "handle"), name: "Handle", text: ctx.brand.handle, font: "body", weight: 500, size: Math.max(30, ctx.min), color: p.muted, align: "center", x: S.x, y: centerY + S.h * 0.6 + 140, w: S.w, h: 50, fit: false })] : []),
  ];
}

/** A layout that needs a real image falls back to a text layout when there isn't one. */
export function resolveLayout(layout: LayoutId, content: SlideContent, assets: AssetInfo): LayoutId {
  const asset = content.imageAssetId ? assets[content.imageAssetId] : undefined;
  if ((layout === "screenshot" || layout === "split") && (!asset || asset.kind === "generated" || asset.kind === "inspiration")) return content.bullets.length ? "list" : "statement";
  return layout;
}

export type ComposeInput = { role: SlideRole; layout: LayoutId; content: SlideContent; backgroundAssetId?: string };

export function composeSlide(input: ComposeInput, opts: { format: FormatId; theme: ThemeId; colors: Partial<BrandColors>; brand: ComposeBrand; index: number; total: number; assets: AssetInfo; slideId?: string; numberInSequence?: number }): Slide {
  const slideId = opts.slideId ?? uid();
  const f = FORMATS[opts.format];
  const p = slidePalette(opts.theme, opts.colors, opts.index, opts.total);
  const ctx: Ctx = { slideId, format: opts.format, W: f.width, H: f.height, S: safeBox(opts.format), p, theme: opts.theme, index: opts.index, total: opts.total, brand: opts.brand, min: f.minTextSize };
  const layout = resolveLayout(input.layout, input.content, opts.assets);
  const c = input.content;
  let layers: Layer[];
  switch (layout) {
    case "cover": layers = cover(ctx, c, opts.assets); break;
    case "numbered": layers = numbered(ctx, c, opts.numberInSequence ?? opts.index); break;
    case "list": layers = list(ctx, c); break;
    case "screenshot": layers = screenshot(ctx, c, opts.assets); break;
    case "split": layers = split(ctx, c, opts.assets); break;
    case "comparison": layers = comparison(ctx, c); break;
    case "cta": layers = cta(ctx, c); break;
    default: layers = statement(ctx, c);
  }
  let background: Fill = p.bg;
  const bgAsset = input.backgroundAssetId ? opts.assets[input.backgroundAssetId] : undefined;
  if (input.backgroundAssetId && bgAsset && (bgAsset.kind === "generated" || bgAsset.kind === "photo")) {
    // An image background gets an overlay in the slide's base color, so text stays readable.
    background = { type: "image", assetId: input.backgroundAssetId, overlay: p.base, overlayOpacity: 0.62 };
  }
  return { id: slideId, role: input.role, layout, content: { ...c }, background, layers: layers.filter((l) => l.kind !== "text" || l.text.trim() !== "") };
}

/** Composes a whole carousel, numbering consecutive "numbered" slides 1, 2, 3. */
export function composeSlides(inputs: ComposeInput[], opts: Omit<Parameters<typeof composeSlide>[1], "index" | "total" | "slideId" | "numberInSequence"> & { ids?: string[] }) {
  let n = 0;
  return inputs.map((input, index) => {
    if (input.layout === "numbered") n += 1;
    return composeSlide(input, { ...opts, index, total: inputs.length, slideId: opts.ids?.[index], numberInSequence: n || 1 });
  });
}

/** Re-lays out existing slides for another format or theme from their content, keeping ids and backgrounds' images. */
export function recompose(slides: Slide[], opts: Omit<Parameters<typeof composeSlides>[1], "ids">) {
  return composeSlides(
    slides.map((s) => ({ role: s.role, layout: s.layout, content: s.content, backgroundAssetId: s.background.type === "image" ? s.background.assetId : undefined })),
    { ...opts, ids: slides.map((s) => s.id) },
  );
}
