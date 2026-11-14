import Konva from "konva";
import { fontById, SINGLE_WEIGHT } from "./fonts";
import { FORMATS } from "./formats";
import type { Fill, FormatId, ImageLayer, Layer, ShapeLayer, Slide, TextLayer } from "./types";

/**
 * The one renderer. The editor, thumbnails and exports all draw slides through buildSlide,
 * so what people edit is exactly what they download. Browser only: load it from client code.
 */

export type FontChoice = { heading: string; body: string };
export type ImageCache = Map<string, HTMLImageElement>;
export type BuildResult = { nodes: Map<string, Konva.Group>; measured: Record<string, number> };

const familyCache = new Map<string, string>();

/** next/font exposes each font as a CSS variable. The canvas needs the real family name behind it. */
export function fontFamily(fontId: string, fonts: FontChoice) {
  const id = fontId === "heading" ? fonts.heading : fontId === "body" ? fonts.body : fontId;
  const cached = familyCache.get(id);
  if (cached) return cached;
  const font = fontById(id);
  const value = getComputedStyle(document.body).getPropertyValue(font.cssVar).trim();
  const family = value ? `${value}, ${font.fallback}` : font.fallback;
  if (value) familyCache.set(id, family);
  return family;
}

const weightFor = (fontId: string, fonts: FontChoice, weight: number) => {
  const id = fontId === "heading" ? fonts.heading : fontId === "body" ? fonts.body : fontId;
  return SINGLE_WEIGHT.has(id) ? 400 : weight;
};

/** Waits for every font a set of slides uses, so measurements and exports are exact. */
export async function ensureFonts(slides: Slide[], fonts: FontChoice) {
  const wanted = new Set<string>();
  for (const s of slides) for (const l of s.layers) if (l.kind === "text") wanted.add(`${weightFor(l.font, fonts, l.weight)} 40px ${fontFamily(l.font, fonts)}`);
  await Promise.all([...wanted].map((spec) => document.fonts.load(spec).catch(() => [])));
}

export function assetUrl(id: string) {
  return `/api/creative/assets/${id}`;
}

/** Loads images from the same origin, so exported canvases are never tainted. */
export async function loadImages(ids: string[], cache: ImageCache) {
  await Promise.all(
    [...new Set(ids)].filter((id) => id && !cache.has(id)).map(
      (id) =>
        new Promise<void>((resolve) => {
          const img = new Image();
          img.onload = () => {
            cache.set(id, img);
            resolve();
          };
          img.onerror = () => resolve();
          img.src = assetUrl(id);
        }),
    ),
  );
}

export function imageIds(slides: Slide[]) {
  return slides.flatMap((s) => [...(s.background.type === "image" ? [s.background.assetId] : []), ...s.layers.filter((l): l is ImageLayer => l.kind === "image").map((l) => l.assetId)]);
}

function roundRect(ctx: Konva.Context, w: number, h: number, r: number) {
  const radius = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(radius, 0);
  ctx.arcTo(w, 0, w, h, radius);
  ctx.arcTo(w, h, 0, h, radius);
  ctx.arcTo(0, h, 0, 0, radius);
  ctx.arcTo(0, 0, w, 0, radius);
  ctx.closePath();
}

/** Crop so an image covers a box without distortion, or fit it inside. */
function placeImage(img: HTMLImageElement, w: number, h: number, fit: "cover" | "contain") {
  const ir = img.naturalWidth / img.naturalHeight;
  const br = w / h;
  if (fit === "contain") {
    const dw = ir > br ? w : h * ir;
    const dh = ir > br ? w / ir : h;
    return new Konva.Image({ image: img, x: (w - dw) / 2, y: (h - dh) / 2, width: dw, height: dh });
  }
  const cw = ir > br ? img.naturalHeight * br : img.naturalWidth;
  const ch = ir > br ? img.naturalHeight : img.naturalWidth / br;
  return new Konva.Image({ image: img, width: w, height: h, crop: { x: (img.naturalWidth - cw) / 2, y: (img.naturalHeight - ch) / 2, width: cw, height: ch } });
}

function missingImage(w: number, h: number) {
  const g = new Konva.Group();
  g.add(new Konva.Rect({ width: w, height: h, fill: "#d9dcd2", cornerRadius: 16 }));
  g.add(new Konva.Text({ text: "Image unavailable", width: w, height: h, align: "center", verticalAlign: "middle", fontSize: Math.max(20, w / 18), fill: "#5d6356" }));
  return g;
}

function background(fill: Fill, W: number, H: number, images: ImageCache) {
  const g = new Konva.Group({ listening: false });
  if (fill.type === "solid") g.add(new Konva.Rect({ width: W, height: H, fill: fill.color }));
  else if (fill.type === "gradient") {
    const a = (fill.angle * Math.PI) / 180;
    const cx = W / 2;
    const cy = H / 2;
    const r = Math.abs(W * Math.sin(a)) / 2 + Math.abs(H * Math.cos(a)) / 2;
    g.add(new Konva.Rect({
      width: W,
      height: H,
      fillLinearGradientStartPoint: { x: cx - Math.sin(a) * r, y: cy + Math.cos(a) * r },
      fillLinearGradientEndPoint: { x: cx + Math.sin(a) * r, y: cy - Math.cos(a) * r },
      fillLinearGradientColorStops: [0, fill.from, 1, fill.to],
    }));
  } else {
    const img = images.get(fill.assetId);
    g.add(new Konva.Rect({ width: W, height: H, fill: fill.overlay }));
    if (img) g.add(placeImage(img, W, H, "cover"));
    g.add(new Konva.Rect({ width: W, height: H, fill: fill.overlay, opacity: fill.overlayOpacity }));
  }
  return g;
}

function textNode(layer: TextLayer, fonts: FontChoice) {
  const family = fontFamily(layer.font, fonts);
  const content = layer.uppercase ? layer.text.toUpperCase() : layer.text;
  const node = new Konva.Text({
    text: content,
    width: layer.w,
    fontFamily: family,
    fontStyle: String(weightFor(layer.font, fonts, layer.weight)),
    fontSize: layer.size,
    lineHeight: layer.lineHeight,
    letterSpacing: layer.letterSpacing,
    align: layer.align,
    fill: layer.color,
    wrap: "word",
  });
  // Shrink to fit: long copy gets smaller instead of overflowing its box.
  let size = layer.size;
  if (layer.fit) {
    while (node.height() > layer.h && size > 14) {
      size -= Math.max(1, Math.round(size * 0.04));
      node.fontSize(size);
    }
  }
  return { node, size };
}

function layerNode(layer: Layer, fonts: FontChoice, images: ImageCache, measured: Record<string, number>) {
  const g = new Konva.Group({ id: layer.id, name: "layer", x: layer.x, y: layer.y, rotation: layer.rotation, opacity: layer.opacity });
  // A transparent hit area the size of the layer, so selection and dragging match its box.
  g.add(new Konva.Rect({ width: layer.w, height: layer.h, fill: "rgba(0,0,0,0)", name: "hit" }));
  if (layer.kind === "text") {
    const { node, size } = textNode(layer, fonts);
    measured[layer.id] = size;
    if (layer.background) {
      g.add(new Konva.Rect({ width: layer.w, height: layer.h, fill: layer.background.color, cornerRadius: layer.background.radius }));
      node.y((layer.h - node.height()) / 2);
    }
    g.add(node);
  } else if (layer.kind === "shape") {
    const s = layer as ShapeLayer;
    if (s.shape === "circle") g.add(new Konva.Ellipse({ x: s.w / 2, y: s.h / 2, radiusX: s.w / 2, radiusY: s.h / 2, fill: s.color }));
    else g.add(new Konva.Rect({ width: s.w, height: s.h, fill: s.color, cornerRadius: s.shape === "pill" ? s.h / 2 : s.radius }));
  } else {
    const img = images.get(layer.assetId);
    const inner = (w: number, h: number, r: number) => {
      const holder = new Konva.Group({ clipFunc: (ctx) => roundRect(ctx, w, h, r) });
      holder.add(img ? placeImage(img, w, h, layer.fit) : missingImage(w, h));
      return holder;
    };
    if (layer.frame === "phone") {
      const bezel = Math.max(12, layer.w * 0.035);
      g.add(new Konva.Rect({ width: layer.w, height: layer.h, fill: "#0c0d10", cornerRadius: layer.radius, shadowColor: "#000", shadowBlur: layer.shadow ? 60 : 0, shadowOpacity: 0.35, shadowOffsetY: 24 }));
      const screen = inner(layer.w - bezel * 2, layer.h - bezel * 2, Math.max(0, layer.radius - bezel));
      screen.position({ x: bezel, y: bezel });
      g.add(screen);
    } else if (layer.frame === "browser") {
      const bar = Math.max(36, layer.w * 0.045);
      const shell = new Konva.Group({ clipFunc: (ctx) => roundRect(ctx, layer.w, layer.h, layer.radius) });
      shell.add(new Konva.Rect({ width: layer.w, height: layer.h, fill: "#ffffff" }));
      shell.add(new Konva.Rect({ width: layer.w, height: bar, fill: "#eceee8" }));
      [0, 1, 2].forEach((i) => shell.add(new Konva.Circle({ x: bar * 0.6 + i * bar * 0.45, y: bar / 2, radius: bar * 0.13, fill: ["#ff7a59", "#ffc978", "#9bd36a"][i] })));
      const body = new Konva.Group({ y: bar });
      body.add(img ? placeImage(img, layer.w, layer.h - bar, layer.fit) : missingImage(layer.w, layer.h - bar));
      shell.add(body);
      if (layer.shadow) g.add(new Konva.Rect({ width: layer.w, height: layer.h, fill: "#ffffff", cornerRadius: layer.radius, shadowColor: "#000", shadowBlur: 50, shadowOpacity: 0.22, shadowOffsetY: 18 }));
      g.add(shell);
    } else {
      if (layer.shadow) g.add(new Konva.Rect({ width: layer.w, height: layer.h, fill: "#ffffff", cornerRadius: layer.radius, shadowColor: "#000", shadowBlur: 40, shadowOpacity: 0.2, shadowOffsetY: 14 }));
      g.add(inner(layer.w, layer.h, layer.radius));
    }
  }
  return g;
}

/** Draws a slide into a Konva container at full size (1 unit = 1 output pixel). */
export function buildSlide(container: Konva.Layer | Konva.Group, slide: Slide, format: FormatId, fonts: FontChoice, images: ImageCache): BuildResult {
  const { width: W, height: H } = FORMATS[format];
  container.add(background(slide.background, W, H, images));
  const nodes = new Map<string, Konva.Group>();
  const measured: Record<string, number> = {};
  for (const layer of slide.layers) {
    const node = layerNode(layer, fonts, images, measured);
    nodes.set(layer.id, node);
    container.add(node);
  }
  return { nodes, measured };
}

/** Renders a slide off screen at its exact export size. */
export async function renderSlide(slide: Slide, format: FormatId, fonts: FontChoice, images: ImageCache, scale = 1) {
  const { width: W, height: H } = FORMATS[format];
  await loadImages(imageIds([slide]), images);
  await ensureFonts([slide], fonts);
  const div = document.createElement("div");
  const stage = new Konva.Stage({ container: div, width: W * scale, height: H * scale });
  const layer = new Konva.Layer({ scale: { x: scale, y: scale } });
  stage.add(layer);
  const result = buildSlide(layer, slide, format, fonts, images);
  layer.draw();
  const canvas = layer.getCanvas()._canvas as HTMLCanvasElement;
  const copy = document.createElement("canvas");
  copy.width = Math.round(W * scale);
  copy.height = Math.round(H * scale);
  copy.getContext("2d")!.drawImage(canvas, 0, 0, copy.width, copy.height);
  stage.destroy();
  return { canvas: copy, measured: result.measured };
}

export function canvasToBlob(canvas: HTMLCanvasElement, type: "png" | "jpg", quality = 0.93) {
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Could not create the image."))), type === "png" ? "image/png" : "image/jpeg", quality);
  });
}

export async function thumbnail(slide: Slide, format: FormatId, fonts: FontChoice, images: ImageCache) {
  const { canvas } = await renderSlide(slide, format, fonts, images, 0.3);
  return canvas.toDataURL("image/jpeg", 0.72);
}
