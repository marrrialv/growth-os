import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";

/** The image shown when a Growth OS link is shared. It has no metrics or customer claims, only what the product does. */
export async function shareCard(size: { width: number; height: number }) {
  const bold = await readFile(join(process.cwd(), "node_modules/geist/dist/fonts/geist-sans/Geist-Bold.ttf"));
  const dots = Array.from({ length: 16 }, (_, column) => Array.from({ length: Math.round((column / 15) ** 2 * 9) }, (_, row) => ({ column, row }))).flat();
  return new ImageResponse(
    <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", padding: 72, background: "#0a0f0b", color: "#eef2e6", fontFamily: "Geist", position: "relative" }}>
      {dots.map(({ column, row }) => (
        <div key={`${column}-${row}`} style={{ position: "absolute", right: 56 + (15 - column) * 34, bottom: 56 + row * 34, width: 10, height: 10, borderRadius: 3, background: "#b8f24e", opacity: 0.14 + (row / 9) * 0.55 }} />
      ))}
      <div style={{ display: "flex", alignItems: "center", gap: 20 }}>
        <svg viewBox="0 0 64 74" width="84" height="97" fill="none">
          <path d="M32 26V13" stroke="#6fae2a" strokeWidth="3.2" strokeLinecap="round" />
          <path d="M32 15C31 7 25 3 17 3c0 8 6 13 15 12Z" fill="#b8f24e" />
          <path d="M32 18c1-7 6-11 14-11 0 8-5 12-14 11Z" fill="#b8f24e" opacity=".82" />
          <rect x="6" y="24" width="52" height="48" rx="17" fill="#b8f24e" />
          <ellipse cx="23" cy="44" rx="7" ry="8.4" fill="#10160a" />
          <ellipse cx="41" cy="44" rx="7" ry="8.4" fill="#10160a" />
          <circle cx="24" cy="42" r="2.7" fill="#fff" />
          <circle cx="42" cy="42" r="2.7" fill="#fff" />
          <circle cx="14" cy="53" r="3.6" fill="#ff86bd" opacity=".55" />
          <circle cx="50" cy="53" r="3.6" fill="#ff86bd" opacity=".55" />
          <path d="M26 56c2 4.4 10 4.4 12 0Z" fill="#10160a" />
        </svg>
        <span style={{ fontSize: 44, letterSpacing: -1.5 }}>Growth OS</span>
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 20, maxWidth: 860 }}>
        <span style={{ fontSize: 76, lineHeight: 1.04, letterSpacing: -3 }}>Find exactly where your business can grow.</span>
        <span style={{ fontSize: 30, color: "#a3ad97" }}>Then get told exactly what to do about it.</span>
      </div>
    </div>,
    { ...size, fonts: [{ name: "Geist", data: bold, weight: 700, style: "normal" }] },
  );
}
