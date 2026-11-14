/**
 * Fonts available on slides. Each one is self-hosted through next/font (see font-loaders.ts)
 * and exposed as a CSS variable, which the canvas renderer resolves to the real family name.
 */
export const FONTS: { id: string; label: string; cssVar: string; fallback: string; style: "sans" | "serif" | "display" | "mono" }[] = [
  { id: "bricolage", label: "Bricolage Grotesque", cssVar: "--font-bricolage", fallback: "sans-serif", style: "display" },
  { id: "geist", label: "Geist", cssVar: "--font-geist-sans", fallback: "sans-serif", style: "sans" },
  { id: "inter", label: "Inter", cssVar: "--font-inter", fallback: "sans-serif", style: "sans" },
  { id: "space-grotesk", label: "Space Grotesk", cssVar: "--font-space-grotesk", fallback: "sans-serif", style: "sans" },
  { id: "outfit", label: "Outfit", cssVar: "--font-outfit", fallback: "sans-serif", style: "sans" },
  { id: "archivo-black", label: "Archivo Black", cssVar: "--font-archivo-black", fallback: "sans-serif", style: "display" },
  { id: "playfair", label: "Playfair Display", cssVar: "--font-playfair", fallback: "serif", style: "serif" },
  { id: "dm-serif", label: "DM Serif Display", cssVar: "--font-dm-serif", fallback: "serif", style: "serif" },
  { id: "geist-mono", label: "Geist Mono", cssVar: "--font-geist-mono", fallback: "monospace", style: "mono" },
];

export const fontById = (id: string) => FONTS.find((f) => f.id === id) ?? FONTS[0];

/** Fonts with only one weight. Bolder weights would be faked by the browser, so the renderer avoids them. */
export const SINGLE_WEIGHT = new Set(["archivo-black", "dm-serif"]);
