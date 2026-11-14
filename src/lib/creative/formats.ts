import type { FormatId } from "./types";

/**
 * Platform formats. Platforms change these, so they live here and nowhere else.
 * Safe areas keep text clear of the interface each app draws on top of the post
 * (TikTok's caption, buttons and progress bar; Instagram's carousel dots).
 * Last reviewed: November 2026. Check each platform's current guidance before relying on the limits.
 */
export type FormatSpec = {
  id: FormatId;
  platform: "instagram" | "tiktok";
  label: string;
  short: string;
  width: number;
  height: number;
  safe: { top: number; right: number; bottom: number; left: number };
  maxSlides: number;
  minSlides: number;
  /** Below this, text is hard to read on a phone at this canvas size. */
  minTextSize: number;
  exportTypes: ("png" | "jpg")[];
};

export const FORMATS: Record<FormatId, FormatSpec> = {
  ig_portrait: {
    id: "ig_portrait",
    platform: "instagram",
    label: "Instagram carousel, portrait 4:5",
    short: "Instagram 4:5",
    width: 1080,
    height: 1350,
    safe: { top: 90, right: 80, bottom: 120, left: 80 },
    maxSlides: 20,
    minSlides: 2,
    minTextSize: 28,
    exportTypes: ["png", "jpg"],
  },
  ig_square: {
    id: "ig_square",
    platform: "instagram",
    label: "Instagram carousel, square 1:1",
    short: "Instagram 1:1",
    width: 1080,
    height: 1080,
    safe: { top: 80, right: 80, bottom: 110, left: 80 },
    maxSlides: 20,
    minSlides: 2,
    minTextSize: 28,
    exportTypes: ["png", "jpg"],
  },
  tiktok: {
    id: "tiktok",
    platform: "tiktok",
    label: "TikTok photo slideshow, 9:16",
    short: "TikTok 9:16",
    width: 1080,
    height: 1920,
    // TikTok overlays the username and caption at the bottom and buttons on the right.
    safe: { top: 160, right: 150, bottom: 470, left: 70 },
    maxSlides: 35,
    minSlides: 2,
    minTextSize: 34,
    exportTypes: ["jpg", "png"],
  },
};

export const FORMAT_LIST = Object.values(FORMATS);

export const safeBox = (format: FormatId) => {
  const f = FORMATS[format];
  return { x: f.safe.left, y: f.safe.top, w: f.width - f.safe.left - f.safe.right, h: f.height - f.safe.top - f.safe.bottom };
};
