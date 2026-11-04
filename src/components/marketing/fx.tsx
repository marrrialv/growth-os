"use client";

import { motion, useInView, useMotionValue, useScroll, useSpring, useTransform } from "motion/react";
import { useReducedMotion } from "@/lib/use-reduced-motion";
import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";

/** Fades content in on scroll. Implemented in CSS, so it stays visible without JavaScript. */
export function Reveal({ children, delay = 0, className }: { children: React.ReactNode; delay?: number; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { once: true, margin: "-70px" });
  return (
    <div ref={ref} className={cn("reveal", inView && "is-in", className)} style={{ "--reveal-delay": `${delay}s` } as React.CSSProperties}>
      {children}
    </div>
  );
}

const GLYPHS = "▖▘▝▗▚▞01<>/+*";

/** Text that decodes itself when it scrolls into view. The real text is always in the DOM for assistive tech. */
export function Scramble({ text, className }: { text: string; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { once: true, margin: "-40px" });
  const reduced = useReducedMotion();
  const [shown, setShown] = useState(text);

  useEffect(() => {
    if (!inView || reduced) return;
    let frame = 0;
    const started = performance.now();
    const tick = (now: number) => {
      const progress = Math.min(1, (now - started) / 800);
      const solved = Math.floor(progress * text.length);
      setShown(
        text
          .split("")
          .map((c, i) => (i < solved || c === " " ? c : GLYPHS[Math.floor(Math.random() * GLYPHS.length)]))
          .join(""),
      );
      if (progress < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [inView, reduced, text]);

  return (
    <span ref={ref} className={cn("relative inline-block", className)}>
      <span className="sr-only">{text}</span>
      <span aria-hidden>{shown}</span>
    </span>
  );
}

/** A mono label that decodes on scroll, placed above section headings. */
export function Eyebrow({ children }: { children: string }) {
  return (
    <p className="eyebrow">
      <span className="live-dot size-1.5" />
      <Scramble text={children} />
    </p>
  );
}

export function Marquee({ items, reverse, speed = 40 }: { items: React.ReactNode[]; reverse?: boolean; speed?: number }) {
  return (
    <div className="marquee-mask overflow-hidden">
      <div className={cn("marquee gap-3 pr-3", reverse && "marquee-reverse")} style={{ "--marquee-speed": `${speed}s` } as React.CSSProperties}>
        {items}
        <div aria-hidden className="contents">{items}</div>
      </div>
    </div>
  );
}

/** Tracks the cursor for the .spotlight glow, and tilts slightly in 3D. */
export function SpotlightCard({ children, className, tilt = true }: { children: React.ReactNode; className?: string; tilt?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const rx = useSpring(useMotionValue(0), { stiffness: 220, damping: 24 });
  const ry = useSpring(useMotionValue(0), { stiffness: 220, damping: 24 });
  const reduced = useReducedMotion();
  return (
    <motion.div
      ref={ref}
      style={tilt && !reduced ? { rotateX: rx, rotateY: ry, transformPerspective: 900 } : undefined}
      onPointerMove={(event) => {
        const box = ref.current?.getBoundingClientRect();
        if (!box) return;
        const x = event.clientX - box.left;
        const y = event.clientY - box.top;
        ref.current!.style.setProperty("--mx", `${x}px`);
        ref.current!.style.setProperty("--my", `${y}px`);
        if (tilt && event.pointerType === "mouse") {
          rx.set(((y / box.height) - 0.5) * -5);
          ry.set(((x / box.width) - 0.5) * 5);
        }
      }}
      onPointerLeave={() => {
        rx.set(0);
        ry.set(0);
      }}
      className={cn("spotlight bg-card rounded-2xl border", className)}
    >
      {children}
    </motion.div>
  );
}

/** Pulls its child gently toward the cursor. */
export function Magnetic({ children, className }: { children: React.ReactNode; className?: string }) {
  const x = useSpring(0, { stiffness: 260, damping: 18 });
  const y = useSpring(0, { stiffness: 260, damping: 18 });
  const reduced = useReducedMotion();
  return (
    <motion.div
      className={cn("inline-block", className)}
      style={reduced ? undefined : { x, y }}
      onPointerMove={(event) => {
        if (event.pointerType !== "mouse") return;
        const box = event.currentTarget.getBoundingClientRect();
        x.set((event.clientX - box.left - box.width / 2) * 0.22);
        y.set((event.clientY - box.top - box.height / 2) * 0.3);
      }}
      onPointerLeave={() => {
        x.set(0);
        y.set(0);
      }}
    >
      {children}
    </motion.div>
  );
}

export function ScrollProgress() {
  const { scrollYProgress } = useScroll();
  const scaleX = useSpring(scrollYProgress, { stiffness: 140, damping: 30 });
  return <motion.div aria-hidden style={{ scaleX }} className="bg-primary fixed inset-x-0 top-0 z-50 h-0.5 origin-left" />;
}

/** Runs a canvas draw loop only while it's on screen. With reduced motion it draws a single frame. */
function useCanvasLoop(draw: (ctx: CanvasRenderingContext2D, w: number, h: number, t: number) => void) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const reduced = useReducedMotion();
  const drawRef = useRef(draw);
  useEffect(() => {
    drawRef.current = draw;
  });

  useEffect(() => {
    const el = canvas.current;
    const ctx = el?.getContext("2d");
    if (!el || !ctx) return;
    let raf = 0;
    let visible = false;
    let w = 0;
    let h = 0;
    const resize = () => {
      const ratio = Math.min(window.devicePixelRatio, 2);
      w = el.clientWidth;
      h = el.clientHeight;
      el.width = w * ratio;
      el.height = h * ratio;
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      if (reduced) drawRef.current(ctx, w, h, 4000);
    };
    const loop = (t: number) => {
      if (!visible) return;
      drawRef.current(ctx, w, h, t);
      raf = requestAnimationFrame(loop);
    };
    const io = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting && !reduced;
      cancelAnimationFrame(raf);
      if (visible) raf = requestAnimationFrame(loop);
    });
    const ro = new ResizeObserver(resize);
    resize();
    io.observe(el);
    ro.observe(el);
    return () => {
      cancelAnimationFrame(raf);
      io.disconnect();
      ro.disconnect();
    };
  }, [reduced]);

  return canvas;
}

/**
 * The signature hero visual: a dot matrix forming a rising growth curve. Pulses travel
 * along it, and dots near the cursor light up and push away.
 */
export function GrowthField({ className }: { className?: string }) {
  const pointer = useRef({ x: -999, y: -999 });
  const canvas = useCanvasLoop((ctx, w, h, t) => {
    ctx.clearRect(0, 0, w, h);
    const gap = w < 640 ? 13 : 15;
    const time = t / 1000;
    for (let x = gap / 2; x < w; x += gap) {
      const nx = x / w;
      // The growth curve: slow at first, then climbing.
      const curve = h * (0.1 + 0.8 * Math.pow(nx, 2.4)) + Math.sin(nx * 22 + time * 0.8) * 9;
      for (let y = h - gap / 2; y > 0; y -= gap) {
        const fromBottom = h - y;
        const edge = curve - fromBottom;
        const inside = edge > 0;
        const pulse = Math.max(0, Math.sin(nx * 9 - time * 1.5 + fromBottom * 0.008));
        let px = x;
        let py = y;
        const dx = x - pointer.current.x;
        const dy = y - pointer.current.y;
        const dist = Math.hypot(dx, dy);
        const near = Math.max(0, 1 - dist / 130);
        if (near > 0 && dist > 0) {
          px += (dx / dist) * near * 12;
          py += (dy / dist) * near * 12;
        }
        const surface = inside ? Math.max(0, 1 - edge / 110) : 0;
        const alpha = inside ? 0.14 + surface * 0.85 + pulse * 0.28 + near * 0.5 : 0.035 + near * 0.55;
        if (alpha < 0.03) continue;
        const spark = inside && surface > 0.86 && Math.sin(x * 12.9 + y * 78.2 + time * 2) > 0.94;
        ctx.fillStyle = spark ? "rgba(255,138,61,1)" : `rgba(184,242,78,${Math.min(1, alpha)})`;
        const size = 1.1 + surface * 1.3 + near * 1.3 + (spark ? 1 : 0);
        ctx.fillRect(px - size / 2, py - size / 2, size, size);
      }
    }
  });
  return (
    <canvas
      ref={canvas}
      aria-hidden
      className={cn("h-full w-full", className)}
      onPointerMove={(e) => {
        const box = e.currentTarget.getBoundingClientRect();
        pointer.current = { x: e.clientX - box.left, y: e.clientY - box.top };
      }}
      onPointerLeave={() => {
        pointer.current = { x: -999, y: -999 };
      }}
    />
  );
}

/** A soft twinkling dot grid for backgrounds. */
export function TwinkleField({ className }: { className?: string }) {
  const canvas = useCanvasLoop((ctx, w, h, t) => {
    ctx.clearRect(0, 0, w, h);
    const time = t / 1000;
    for (let x = 12; x < w; x += 24) {
      for (let y = 12; y < h; y += 24) {
        const seed = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453;
        const twinkle = Math.pow(Math.max(0, Math.sin(time * 0.7 + (seed - Math.floor(seed)) * 6.28)), 6);
        ctx.fillStyle = `rgba(184,242,78,${0.05 + twinkle * 0.6})`;
        ctx.fillRect(x, y, 1.6, 1.6);
      }
    }
  });
  return <canvas ref={canvas} aria-hidden className={cn("pointer-events-none h-full w-full", className)} />;
}

/** Tilts and lands a child as it scrolls into place, like a screen being set down. */
export function ScrollTilt({ children, className }: { children: React.ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start end", "center center"] });
  const rotateX = useTransform(scrollYProgress, [0, 1], [24, 0]);
  const scale = useTransform(scrollYProgress, [0, 1], [0.9, 1]);
  const reduced = useReducedMotion();
  return (
    <div ref={ref} className={className} style={{ perspective: 1400 }}>
      <motion.div style={reduced ? undefined : { rotateX, scale, transformOrigin: "center top" }}>{children}</motion.div>
    </div>
  );
}

/** Types out text once it's in view. */
export function useTypewriter(text: string, active: boolean, speed = 14) {
  const reduced = useReducedMotion();
  const [count, setCount] = useState(0);
  useEffect(() => {
    if (!active || reduced) return;
    let i = 0;
    const id = setInterval(() => {
      i += 2;
      setCount(Math.min(i, text.length));
      if (i >= text.length) clearInterval(id);
    }, speed);
    return () => {
      clearInterval(id);
      setCount(0);
    };
  }, [text, active, speed, reduced]);
  return { typed: reduced ? text : text.slice(0, count), done: reduced || count >= text.length };
}
