/** A short burst of leaves from a point on screen. Does nothing when reduced motion is requested. */
export function leafBurst(x: number, y: number, count = 26) {
  if (typeof window === "undefined") return;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

  const canvas = document.createElement("canvas");
  canvas.setAttribute("aria-hidden", "true");
  canvas.style.cssText = "position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:9999";
  const ratio = Math.min(window.devicePixelRatio, 2);
  canvas.width = window.innerWidth * ratio;
  canvas.height = window.innerHeight * ratio;
  document.body.appendChild(canvas);
  const ctx = canvas.getContext("2d");
  if (!ctx) return canvas.remove();
  ctx.scale(ratio, ratio);

  const colors = ["#b8f24e", "#8fd42f", "#ff8a3d", "#69d2ff", "#ff86bd"];
  const leaves = Array.from({ length: count }, () => {
    const angle = Math.random() * Math.PI * 2;
    const speed = 3 + Math.random() * 6;
    return {
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 4,
      size: 4 + Math.random() * 5,
      turn: Math.random() * Math.PI,
      spin: (Math.random() - 0.5) * 0.3,
      color: colors[Math.floor(Math.random() * colors.length)],
    };
  });

  const started = performance.now();
  const tick = (now: number) => {
    const age = now - started;
    ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
    ctx.globalAlpha = Math.max(0, 1 - age / 1100);
    for (const leaf of leaves) {
      leaf.vy += 0.22;
      leaf.vx *= 0.985;
      leaf.x += leaf.vx;
      leaf.y += leaf.vy;
      leaf.turn += leaf.spin;
      ctx.save();
      ctx.translate(leaf.x, leaf.y);
      ctx.rotate(leaf.turn);
      ctx.fillStyle = leaf.color;
      ctx.beginPath();
      ctx.ellipse(0, 0, leaf.size, leaf.size / 2.2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    if (age < 1100) requestAnimationFrame(tick);
    else canvas.remove();
  };
  requestAnimationFrame(tick);
}
