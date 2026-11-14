import { describe, expect, it } from "vitest";
import { preflight } from "@/lib/creative/checks";
import { contrast } from "@/lib/creative/color";
import { applyLayerChanges, ruleBasedEdit } from "@/lib/creative/edit";
import { FORMATS, FORMAT_LIST, safeBox } from "@/lib/creative/formats";
import { FORMAT_IDEAS, TREND_SOURCES } from "@/lib/creative/ideas";
import { composeSlide, composeSlides, recompose, type ComposeInput } from "@/lib/creative/layout";
import { DEFAULT_COLORS, THEMES, emptyContent, type FormatId, type TextLayer } from "@/lib/creative/types";

const colors = { ...DEFAULT_COLORS };
const brand = { colors, logoAssetId: null, handle: "nudgebill.example" };
const shot = "11111111-1111-4111-8111-111111111111";
const assets = { [shot]: { kind: "screenshot" as const, width: 1170, height: 2532 } };

const content = (over: Partial<ReturnType<typeof emptyContent>> = {}) => ({ ...emptyContent(), headline: "Late invoices are a reminder problem", body: "Most clients forget, they don't refuse.", ...over });

const inputs: ComposeInput[] = [
  { role: "hook", layout: "cover", content: content({ kicker: "Nudgebill" }) },
  { role: "problem", layout: "statement", content: content() },
  { role: "point", layout: "list", content: content({ bullets: ["Send on time", "Follow up twice", "Stop chasing by hand"] }) },
  { role: "how", layout: "screenshot", content: content({ imageAssetId: shot }) },
  { role: "comparison", layout: "comparison", content: content({ kicker: "Before | After", bullets: ["Spreadsheets | One list", "Chasing | Automatic nudges"] }) },
  { role: "cta", layout: "cta", content: content({ headline: "Try Nudgebill", cta: "Start free" }) },
];

const texts = (layers: { kind: string }[]) => layers.filter((l): l is TextLayer => l.kind === "text");

describe("layout engine", () => {
  for (const format of Object.keys(FORMATS) as FormatId[]) {
    for (const { id: theme } of THEMES) {
      it(`keeps text inside the safe area and readable: ${format} / ${theme}`, () => {
        const slides = composeSlides(inputs, { format, theme, colors, brand, assets });
        expect(slides).toHaveLength(inputs.length);
        const checks = preflight(slides, format, { imageSizes: { [shot]: assets[shot] } });
        expect(checks.filter((c) => c.level === "error")).toEqual([]);
        const box = safeBox(format);
        for (const slide of slides) {
          for (const t of texts(slide.layers).filter((l) => l.text.trim())) {
            expect(t.x).toBeGreaterThanOrEqual(box.x - 1);
            expect(t.x + t.w).toBeLessThanOrEqual(box.x + box.w + 1);
            expect(t.size).toBeGreaterThanOrEqual(FORMATS[format].minTextSize);
          }
        }
      });
    }
  }

  it("never shows a product screen it wasn't given", () => {
    const slide = composeSlide({ role: "how", layout: "screenshot", content: content() }, { format: "ig_portrait", theme: "brand-bold", colors, brand, index: 1, total: 5, assets: {} });
    expect(slide.layout).not.toBe("screenshot");
    expect(slide.layers.some((l) => l.kind === "image")).toBe(false);
  });

  it("uses only real screenshot ids", () => {
    const slide = composeSlide({ role: "how", layout: "screenshot", content: content({ imageAssetId: "made-up" }) }, { format: "ig_portrait", theme: "brand-bold", colors, brand, index: 1, total: 5, assets });
    expect(slide.layers.some((l) => l.kind === "image" && l.assetId === "made-up")).toBe(false);
  });

  it("recomposes to another platform as a new layout, keeping the words", () => {
    const portrait = composeSlides(inputs, { format: "ig_portrait", theme: "dark-premium", colors, brand, assets });
    const tiktok = recompose(portrait, { format: "tiktok", theme: "dark-premium", colors, brand, assets });
    expect(tiktok.map((s) => s.content.headline)).toEqual(portrait.map((s) => s.content.headline));
    const box = safeBox("tiktok");
    for (const t of tiktok.flatMap((s) => texts(s.layers))) expect(t.y + t.h).toBeLessThanOrEqual(box.y + box.h + 1);
  });

  it("formats match each platform's documented size", () => {
    expect(FORMATS.ig_portrait).toMatchObject({ width: 1080, height: 1350 });
    expect(FORMATS.ig_square).toMatchObject({ width: 1080, height: 1080 });
    expect(FORMATS.tiktok).toMatchObject({ width: 1080, height: 1920 });
    expect(FORMAT_LIST).toHaveLength(3);
  });
});

describe("edits", () => {
  const slide = composeSlide(inputs[1], { format: "ig_portrait", theme: "brand-bold", colors, brand, index: 1, total: 6, assets, slideId: "s1" });
  const headline = slide.layers.find((l) => l.id === "s1-headline") as TextLayer;

  it("changes only the layer it names", () => {
    const edited = applyLayerChanges(slide, { summary: "", background: { type: "keep", color: "", color2: "" }, layers: [{ id: "s1-headline", text: "", font_size: headline.size + 20, color: "", weight: 0, align: "", x: -1, y: -1, w: 0, h: 0, remove: false, asset_id: "" }], rewrite: { enabled: false, layout: "", kicker: "", headline: "", body: "", bullets: [], cta: "" } }, new Set());
    const after = edited.layers.find((l) => l.id === "s1-headline") as TextLayer;
    expect(after.size).toBe(headline.size + 20);
    expect(after.text).toBe(headline.text);
    expect(edited.layers.filter((l) => l.id !== "s1-headline")).toEqual(slide.layers.filter((l) => l.id !== "s1-headline"));
    expect(edited.background).toEqual(slide.background);
  });

  it("refuses asset ids that don't exist", () => {
    const withImage = composeSlide(inputs[3], { format: "ig_portrait", theme: "brand-bold", colors, brand, index: 3, total: 6, assets, slideId: "s2" });
    const image = withImage.layers.find((l) => l.kind === "image")!;
    const edited = applyLayerChanges(withImage, { summary: "", background: { type: "keep", color: "", color2: "" }, layers: [{ id: image.id, text: "", font_size: 0, color: "", weight: 0, align: "", x: -1, y: -1, w: 0, h: 0, remove: false, asset_id: "invented" }], rewrite: { enabled: false, layout: "", kicker: "", headline: "", body: "", bullets: [], cta: "" } }, new Set([shot]));
    expect(edited.layers.find((l) => l.id === image.id)).toMatchObject({ assetId: shot });
  });

  it("understands simple requests without AI, and admits when it can't", () => {
    const bigger = ruleBasedEdit(slide, "Make this headline larger", { screenshotIds: [], selectedLayerId: null, base: "#ffffff", text: "#10160a" });
    expect(bigger?.layers[0]).toMatchObject({ id: "s1-headline" });
    expect(bigger!.layers[0].font_size).toBeGreaterThan(headline.size);
    expect(ruleBasedEdit(slide, "Make it feel like autumn in Kyoto", { screenshotIds: [], selectedLayerId: null, base: "#ffffff", text: "#10160a" })).toBeNull();
  });
});

describe("export checks", () => {
  it("flags unreadable text", () => {
    const slide = composeSlide(inputs[1], { format: "ig_square", theme: "light-editorial", colors, brand, index: 1, total: 3, assets: {}, slideId: "x" });
    const bad = { ...slide, background: { type: "solid" as const, color: "#ffffff" }, layers: slide.layers.map((l) => (l.kind === "text" ? { ...l, color: "#f4f4f4" } : l)) };
    expect(contrast("#ffffff", "#f4f4f4")).toBeLessThan(2);
    expect(preflight([bad, bad, bad], "ig_square").some((c) => c.level === "error")).toBe(true);
  });

  it("flags too many slides", () => {
    const one = composeSlide(inputs[1], { format: "ig_square", theme: "brand-bold", colors, brand, index: 0, total: 1, assets: {} });
    expect(preflight(Array(FORMATS.ig_square.maxSlides + 1).fill(one), "ig_square").some((c) => c.level === "error")).toBe(true);
  });
});

describe("inspiration", () => {
  it("claims no trend data while no source is connected", () => {
    expect(TREND_SOURCES).toEqual([]);
    for (const idea of FORMAT_IDEAS) expect(JSON.stringify(idea)).not.toMatch(/trending|viral|\d+%/i);
  });
});
