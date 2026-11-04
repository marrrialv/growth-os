"use client";

import { AnimatePresence, motion, useInView, useMotionValue, useSpring, useTransform, type MotionValue } from "motion/react";
import { useReducedMotion } from "@/lib/use-reduced-motion";
import { useEffect, useRef, useState } from "react";
import { Sprout } from "@/components/sprout";
import { cn } from "@/lib/utils";
import { BRANDS, type BrandId } from "../brand-icons";

type Tile = { id: BrandId; label: string; x: number; y: number; size: number; tilt: number; depth: number; desktopOnly?: boolean };

/** Yellow logos need a yellow tile to stay legible, which is also how these brands present them. */
const TILE_STYLES: Partial<Record<BrandId, { background: string; fill: string }>> = {
  snapchat: { background: "#FFFC00", fill: "#111111" },
  mailchimp: { background: "#FFE01B", fill: "#241C15" },
};

/** What Growth OS writes for each platform. Every entry matches a real Marketing Studio format. */
const TILES: Tile[] = [
  { id: "instagram", label: "Social posts", x: 25, y: 22, size: 84, tilt: -8, depth: 26 },
  { id: "tiktok", label: "Short-form video hooks", x: 40, y: 12, size: 72, tilt: 7, depth: 16 },
  { id: "youtube", label: "Video scripts", x: 62, y: 14, size: 80, tilt: -5, depth: 22 },
  { id: "x", label: "Social posts", x: 75, y: 27, size: 68, tilt: 9, depth: 14 },
  { id: "facebook", label: "Social posts", x: 15, y: 48, size: 72, tilt: 6, depth: 18 },
  { id: "linkedin", label: "Social posts", x: 85, y: 50, size: 78, tilt: -7, depth: 24 },
  { id: "meta", label: "Meta Ads copy", x: 29, y: 72, size: 76, tilt: 8, depth: 20 },
  { id: "googleads", label: "Google Ads copy", x: 71, y: 75, size: 84, tilt: 6, depth: 28 },
  { id: "mailchimp", label: "Email sequences", x: 48, y: 88, size: 68, tilt: -6, depth: 15 },
  { id: "pinterest", label: "Content ideas", x: 6, y: 24, size: 58, tilt: -10, depth: 10, desktopOnly: true },
  { id: "threads", label: "Social posts", x: 93, y: 22, size: 60, tilt: 10, depth: 11, desktopOnly: true },
  { id: "substack", label: "Newsletters", x: 92, y: 79, size: 62, tilt: -9, depth: 12, desktopOnly: true },
  { id: "shopify", label: "Product descriptions", x: 8, y: 77, size: 66, tilt: 9, depth: 13, desktopOnly: true },
  { id: "snapchat", label: "Short-form video hooks", x: 55, y: 2, size: 50, tilt: -12, depth: 8, desktopOnly: true },
  { id: "reddit", label: "Content ideas", x: 33, y: 46, size: 52, tilt: -6, depth: 34, desktopOnly: true },
  { id: "wordpress", label: "Landing-page headlines", x: 67, y: 47, size: 56, tilt: 8, depth: 32, desktopOnly: true },
];

function LogoTile({
  tile,
  index,
  inView,
  active,
  reduced,
  px,
  py,
  onSelect,
}: {
  tile: Tile;
  index: number;
  inView: boolean;
  active: boolean;
  reduced: boolean;
  px: MotionValue<number>;
  py: MotionValue<number>;
  onSelect: (index: number | null) => void;
}) {
  const brand = BRANDS[tile.id];
  const tileStyle = TILE_STYLES[tile.id];
  const x = useTransform(px, (v) => v * tile.depth);
  const y = useTransform(py, (v) => v * tile.depth);
  const landed = inView || reduced;
  return (
    <motion.div
      className={cn("absolute z-10", tile.desktopOnly && "hidden md:block", active && "z-20")}
      initial={false}
      animate={{ left: landed ? `${tile.x}%` : "50%", top: landed ? `${tile.y}%` : "50%", opacity: landed ? 1 : 0 }}
      transition={reduced ? { duration: 0 } : { type: "spring", stiffness: 90, damping: 11, delay: index * 0.045 }}
      style={reduced ? undefined : { x, y }}
    >
      <div className="-translate-x-1/2 -translate-y-1/2">
        <div className="float-slow" style={{ animationDuration: `${5 + (index % 5)}s`, animationDelay: `${index * -0.7}s` }}>
          <motion.button
            type="button"
            aria-label={`${brand.name}: ${tile.label}`}
            onMouseEnter={() => onSelect(index)}
            onMouseLeave={() => onSelect(null)}
            onFocus={() => onSelect(index)}
            onBlur={() => onSelect(null)}
            onClick={() => onSelect(index)}
            animate={{ scale: active ? 1.16 : 1, rotate: active ? 0 : tile.tilt }}
            transition={{ type: "spring", stiffness: 420, damping: 15 }}
            style={{ "--tile": `${tile.size}px`, background: tileStyle?.background } as React.CSSProperties}
            className={cn(
              "flex size-[calc(var(--tile)*0.72)] items-center justify-center rounded-[26%] bg-white md:size-[var(--tile)]",
              active ? "shadow-[0_0_0_2px_var(--primary),0_18px_50px_-8px_rgb(184,242,78,0.55)]" : "shadow-[0_18px_40px_-14px_rgb(0,0,0,0.85)]",
            )}
          >
            <svg viewBox="0 0 24 24" className="size-[48%]" fill={tileStyle?.fill ?? brand.color} aria-hidden>
              <path d={brand.path} />
            </svg>
          </motion.button>
        </div>
        <AnimatePresence>
          {active && (
            <motion.span
              initial={{ opacity: 0, y: 6, scale: 0.9 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 4 }}
              transition={{ duration: 0.16 }}
              className={cn(
                "bg-popover pointer-events-none absolute top-full mt-3 rounded-lg border px-2.5 py-1 text-center font-mono text-[0.6875rem] whitespace-nowrap shadow-[var(--shadow-float)]",
                tile.x < 30 ? "left-0" : tile.x > 70 ? "right-0" : "left-1/2 -translate-x-1/2",
              )}
            >
              {brand.name}: {tile.label}
            </motion.span>
          )}
        </AnimatePresence>
      </div>
    </motion.div>
  );
}

/** Platform logos burst out of Sprout, drift with the cursor, and take turns receiving a beam of copy. */
export function LogoCloud() {
  const stage = useRef<HTMLDivElement>(null);
  const inView = useInView(stage, { once: true, margin: "-15%" });
  const onScreen = useInView(stage);
  const reduced = useReducedMotion();
  const [auto, setAuto] = useState(0);
  const [hovered, setHovered] = useState<number | null>(null);
  const [isDesktop, setIsDesktop] = useState(true);
  const px = useSpring(useMotionValue(0), { stiffness: 60, damping: 16 });
  const py = useSpring(useMotionValue(0), { stiffness: 60, damping: 16 });

  useEffect(() => {
    const query = window.matchMedia("(min-width: 768px)");
    const update = () => setIsDesktop(query.matches);
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);

  const count = isDesktop ? TILES.length : TILES.filter((t) => !t.desktopOnly).length;

  useEffect(() => {
    if (!onScreen || reduced || hovered !== null) return;
    const id = setInterval(() => setAuto((a) => (a + 1 + Math.floor(Math.random() * 3)) % count), 1500);
    return () => clearInterval(id);
  }, [onScreen, reduced, hovered, count]);

  const activeIndex = hovered ?? (inView && !reduced ? auto % count : null);
  const activeTile = activeIndex === null ? null : TILES[activeIndex];

  return (
    <div
      ref={stage}
      className="relative mx-auto h-[28rem] w-full max-w-6xl md:h-[38rem]"
      onPointerMove={(event) => {
        if (event.pointerType !== "mouse") return;
        const box = event.currentTarget.getBoundingClientRect();
        px.set((event.clientX - box.left) / box.width - 0.5);
        py.set((event.clientY - box.top) / box.height - 0.5);
      }}
      onPointerLeave={() => {
        px.set(0);
        py.set(0);
      }}
    >
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="pointer-events-none absolute inset-0 size-full" aria-hidden>
        {inView &&
          TILES.map((tile) => (
            <line key={tile.id} x1="50" y1="50" x2={tile.x} y2={tile.y} stroke="var(--border)" strokeWidth="1" strokeDasharray="2 6" vectorEffect="non-scaling-stroke" />
          ))}
        {activeTile && (
          <motion.line
            key={`${activeIndex}-${auto}`}
            x1="50"
            y1="50"
            x2={activeTile.x}
            y2={activeTile.y}
            stroke="var(--primary)"
            strokeWidth="2"
            vectorEffect="non-scaling-stroke"
            initial={{ pathLength: 0, opacity: 1 }}
            animate={{ pathLength: 1, opacity: 0.9 }}
            transition={{ duration: 0.45, ease: "easeOut" }}
            style={{ filter: "drop-shadow(0 0 6px var(--primary))" }}
          />
        )}
      </svg>

      <div className="absolute top-1/2 left-1/2 z-20 -translate-x-1/2 -translate-y-1/2">
        <motion.div
          key={activeIndex ?? "still"}
          initial={{ scale: reduced ? 1 : 0.92 }}
          animate={{ scale: 1 }}
          transition={{ type: "spring", stiffness: 500, damping: 12 }}
          className="bg-charcoal border-primary/50 flex size-28 items-center justify-center rounded-[28%] border shadow-[0_0_70px_-6px_rgb(184,242,78,0.55)] md:size-36"
        >
          <Sprout size={isDesktop ? 84 : 64} mood="happy" />
        </motion.div>
      </div>

      {TILES.map((tile, index) => (
        <LogoTile
          key={tile.id}
          tile={tile}
          index={index}
          inView={inView}
          active={activeIndex === index}
          reduced={reduced}
          px={px}
          py={py}
          onSelect={setHovered}
        />
      ))}
    </div>
  );
}
