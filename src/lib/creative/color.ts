/** Small color helpers for contrast and tints. Pure, so the layout engine and checks share them. */

export function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace("#", "").trim();
  const full = clean.length === 3 ? clean.split("").map((c) => c + c).join("") : clean.padEnd(6, "0").slice(0, 6);
  const n = Number.parseInt(full, 16);
  return Number.isNaN(n) ? [0, 0, 0] : [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export const rgbToHex = (r: number, g: number, b: number) => `#${[r, g, b].map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0")).join("")}`;

export function isHex(value: string) {
  return /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(value.trim());
}

function channel(v: number) {
  const s = v / 255;
  return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
}

export function luminance(hex: string) {
  const [r, g, b] = hexToRgb(hex);
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

/** WCAG contrast ratio between two colors, from 1 to 21. */
export function contrast(a: string, b: string) {
  const [l1, l2] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (l1 + 0.05) / (l2 + 0.05);
}

/** Whichever of the two candidates reads better on the background. */
export function readableOn(background: string, dark = "#10160a", light = "#ffffff") {
  return contrast(background, dark) >= contrast(background, light) ? dark : light;
}

export function mix(a: string, b: string, amount: number) {
  const [r1, g1, b1] = hexToRgb(a);
  const [r2, g2, b2] = hexToRgb(b);
  return rgbToHex(r1 + (r2 - r1) * amount, g1 + (g2 - g1) * amount, b1 + (b2 - b1) * amount);
}

/** The most distinct colors of a list, for palettes extracted from images. */
export function distinctColors(colors: string[], limit = 6, minDistance = 48) {
  const out: string[] = [];
  for (const c of colors) {
    const [r, g, b] = hexToRgb(c);
    if (out.every((o) => {
      const [r2, g2, b2] = hexToRgb(o);
      return Math.hypot(r - r2, g - g2, b - b2) >= minDistance;
    })) out.push(c);
    if (out.length >= limit) break;
  }
  return out;
}
