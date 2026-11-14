import { z } from "zod";

/** Validates slides coming back from the editor, so a saved project can always be rendered. */
const hex = z.string().regex(/^#[0-9a-fA-F]{6}$/);
const num = (min: number, max: number) => z.number().finite().min(min).max(max);
const id = z.string().min(1).max(120);

const base = { id, name: z.string().max(80), x: num(-4000, 6000), y: num(-4000, 6000), w: num(0, 6000), h: num(0, 6000), rotation: num(-360, 360), opacity: num(0, 1) };

const text = z.object({
  ...base,
  kind: z.literal("text"),
  text: z.string().max(2000),
  font: z.string().max(40),
  size: num(8, 400),
  weight: num(100, 900),
  color: hex,
  align: z.enum(["left", "center", "right"]),
  lineHeight: num(0.6, 3),
  letterSpacing: num(-20, 40),
  uppercase: z.boolean(),
  fit: z.boolean(),
  background: z.object({ color: hex, radius: num(0, 400), padX: num(0, 400), padY: num(0, 400) }).nullable(),
});
const image = z.object({ ...base, kind: z.literal("image"), assetId: z.string().uuid(), fit: z.enum(["cover", "contain"]), radius: num(0, 1000), frame: z.enum(["none", "phone", "browser", "card"]), shadow: z.boolean() });
const shape = z.object({ ...base, kind: z.literal("shape"), shape: z.enum(["rect", "circle", "pill", "line"]), color: hex, radius: num(0, 2000) });

export const fillSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("solid"), color: hex }),
  z.object({ type: z.literal("gradient"), from: hex, to: hex, angle: num(0, 360) }),
  z.object({ type: z.literal("image"), assetId: z.string().uuid(), overlay: hex, overlayOpacity: num(0, 1) }),
]);

export const slideSchema = z.object({
  id,
  role: z.enum(["hook", "problem", "insight", "point", "how", "proof", "comparison", "cta"]),
  layout: z.enum(["cover", "statement", "numbered", "list", "screenshot", "split", "comparison", "cta"]),
  content: z.object({ kicker: z.string().max(300), headline: z.string().max(600), body: z.string().max(1500), bullets: z.array(z.string().max(300)).max(12), cta: z.string().max(120), imageAssetId: z.string().max(60) }),
  background: fillSchema,
  layers: z.array(z.discriminatedUnion("kind", [text, image, shape])).max(60),
});

export const slidesSchema = z.array(slideSchema).max(35);

/** Every asset a set of slides points at, so ownership can be checked before saving. */
export function referencedAssets(slides: z.infer<typeof slidesSchema>) {
  const ids = new Set<string>();
  for (const s of slides) {
    if (s.background.type === "image") ids.add(s.background.assetId);
    for (const l of s.layers) if (l.kind === "image") ids.add(l.assetId);
    if (s.content.imageAssetId) ids.add(s.content.imageAssetId);
  }
  return [...ids];
}
