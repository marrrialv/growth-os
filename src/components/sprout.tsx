"use client";

import { useEffect, useRef } from "react";
import { cn } from "@/lib/utils";

export type SproutMood = "idle" | "happy" | "think";

/**
 * Sprout, the Growth OS mascot: a little block with a seedling on its head.
 * The pupils follow the cursor, it blinks, and its leaves sway.
 */
export function Sprout({
  size = 64,
  mood = "idle",
  track = true,
  color = "var(--primary)",
  className,
}: {
  size?: number;
  mood?: SproutMood;
  track?: boolean;
  color?: string;
  className?: string;
}) {
  const svg = useRef<SVGSVGElement>(null);
  const left = useRef<SVGCircleElement>(null);
  const right = useRef<SVGCircleElement>(null);

  useEffect(() => {
    if (!track) return;
    let frame = 0;
    const onMove = (event: PointerEvent) => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        if (!svg.current) return;
        const box = svg.current.getBoundingClientRect();
        const dx = event.clientX - (box.left + box.width / 2);
        const dy = event.clientY - (box.top + box.height * 0.6);
        const length = Math.hypot(dx, dy) || 1;
        const reach = Math.min(length / 60, 1) * 2.6;
        const transform = `translate(${(dx / length) * reach}px, ${(dy / length) * reach}px)`;
        if (left.current) left.current.style.transform = transform;
        if (right.current) right.current.style.transform = transform;
      });
    };
    window.addEventListener("pointermove", onMove, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("pointermove", onMove);
    };
  }, [track]);

  return (
    <svg
      ref={svg}
      viewBox="0 0 64 74"
      width={size}
      height={(size * 74) / 64}
      fill="none"
      aria-hidden
      className={cn("shrink-0 overflow-visible", className)}
    >
      <path d="M32 26V13" stroke="#6fae2a" strokeWidth="3.2" strokeLinecap="round" />
      <path className="sprout-leaf" d="M32 15C31 7 25 3 17 3c0 8 6 13 15 12Z" fill={color} />
      <path className="sprout-leaf sprout-leaf-alt" d="M32 18c1-7 6-11 14-11 0 8-5 12-14 11Z" fill={color} opacity=".82" />
      <rect x="6" y="24" width="52" height="48" rx="17" fill={color} />
      <rect x="6" y="56" width="52" height="16" rx="14" fill="#10160a" opacity=".1" />
      <g className="sprout-eye">
        <ellipse cx="23" cy="44" rx="7" ry="8.4" fill="#10160a" />
        <ellipse cx="41" cy="44" rx="7" ry="8.4" fill="#10160a" />
        <circle ref={left} cx="24" cy="42" r="2.7" fill="#fff" />
        <circle ref={right} cx="42" cy="42" r="2.7" fill="#fff" />
      </g>
      <circle cx="14" cy="53" r="3.6" fill="#ff86bd" opacity=".55" />
      <circle cx="50" cy="53" r="3.6" fill="#ff86bd" opacity=".55" />
      {mood === "happy" ? (
        <path d="M26 56c2 4.4 10 4.4 12 0Z" fill="#10160a" />
      ) : mood === "think" ? (
        <circle cx="33" cy="58" r="2.3" fill="#10160a" />
      ) : (
        <path d="M28 57c1.6 2 6.4 2 8 0" stroke="#10160a" strokeWidth="2.2" strokeLinecap="round" />
      )}
    </svg>
  );
}

/** A small, still version for logos and tight spaces. */
export function SproutMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden className={cn("size-7", className)}>
      <rect width="24" height="24" rx="7.5" fill="var(--primary)" />
      <path d="M12 8.2V5.4" stroke="var(--primary-foreground)" strokeWidth="1.5" strokeLinecap="round" />
      <path d="M12 5.6c-.3-1.9-1.7-2.9-3.6-2.9 0 1.9 1.5 3.1 3.6 2.9Z" fill="var(--primary-foreground)" />
      <path d="M12 6.2c.3-1.6 1.5-2.5 3.2-2.5 0 1.7-1.3 2.7-3.2 2.5Z" fill="var(--primary-foreground)" opacity=".75" />
      <ellipse cx="8.4" cy="13.2" rx="2.6" ry="3" fill="var(--primary-foreground)" />
      <ellipse cx="15.6" cy="13.2" rx="2.6" ry="3" fill="var(--primary-foreground)" />
      <circle cx="9.2" cy="12.2" r="1.05" fill="#fff" />
      <circle cx="16.4" cy="12.2" r="1.05" fill="#fff" />
      <path d="M9.9 18c.9 1.7 3.3 1.7 4.2 0Z" fill="var(--primary-foreground)" />
    </svg>
  );
}
