"use client";

import { AnimatePresence, motion, useInView } from "motion/react";
import { Mail } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { SpotlightCard } from "../fx";
import { cn } from "@/lib/utils";

function Tile({ title, body, children, className }: { title: string; body: string; children: React.ReactNode; className?: string }) {
  return (
    <SpotlightCard className={cn("flex min-h-[19rem] flex-col overflow-hidden", className)}>
      <div className="relative flex min-h-40 flex-1 items-center justify-center overflow-hidden p-4">{children}</div>
      <div className="p-5 pt-0">
        <h3 className="font-display text-lg font-semibold tracking-tight">{title}</h3>
        <p className="text-muted-foreground mt-1 text-[0.8125rem] leading-relaxed">{body}</p>
      </div>
    </SpotlightCard>
  );
}

function Radar() {
  const blips = [
    { x: 32, y: 34, label: "Observed", c: "var(--primary)" },
    { x: 66, y: 42, label: "Inferred", c: "#ffc978" },
    { x: 44, y: 70, label: "Unavailable", c: "var(--muted-foreground)" },
  ];
  return (
    <div className="relative aspect-square w-44">
      <svg viewBox="0 0 100 100" className="absolute inset-0" aria-hidden>
        {[48, 32, 16].map((r) => (<circle key={r} cx="50" cy="50" r={r} fill="none" stroke="var(--border)" strokeWidth=".6" />))}
        <path d="M50 2V98M2 50H98" stroke="var(--border)" strokeWidth=".4" />
        <g className="radar-sweep" style={{ transformBox: "view-box" }}>
          <path d="M50 50L50 2A48 48 0 0 1 84 16Z" fill="var(--primary)" opacity=".22" />
        </g>
      </svg>
      {blips.map((b, i) => (
        <motion.span key={b.label} className="absolute flex items-center gap-1" style={{ left: `${b.x}%`, top: `${b.y}%` }} animate={{ opacity: [0.35, 1, 0.35] }} transition={{ repeat: Infinity, duration: 3, delay: i * 0.9 }}>
          <span className="size-2 rounded-full" style={{ background: b.c }} />
          <span className="text-muted-foreground font-mono text-[0.5625rem]">{b.label}</span>
        </motion.span>
      ))}
    </div>
  );
}

function Tiers() {
  const [picked, setPicked] = useState(1);
  useEffect(() => {
    const id = setInterval(() => setPicked((p) => (p + 1) % 3), 2100);
    return () => clearInterval(id);
  }, []);
  return (
    <div className="flex items-end gap-2.5" aria-hidden>
      {["Basic", "Plus", "Max"].map((name, i) => (
        <motion.div key={name} animate={{ height: 62 + i * 30 + (picked === i ? 18 : 0) }} transition={{ type: "spring", stiffness: 280, damping: 16 }} className={cn("flex w-16 items-start justify-center rounded-xl border pt-2 font-mono text-[0.625rem] transition-colors", picked === i ? "bg-primary text-primary-foreground border-primary" : "bg-muted text-muted-foreground")}>
          {name}
        </motion.div>
      ))}
    </div>
  );
}

function EmailStream() {
  const items = ["Welcome", "Your first step", "Stuck? Try this", "See what's next"];
  return (
    <div className="w-full space-y-1.5" aria-hidden>
      {items.map((label, i) => (
        <motion.div key={label} className="bg-muted flex items-center gap-2 rounded-lg border px-3 py-1.5" animate={{ x: [0, 10, 0] }} transition={{ repeat: Infinity, duration: 3.2, delay: i * 0.4, ease: "easeInOut" }}>
          <Mail className="text-primary size-3" />
          <span className="text-xs">{label}</span>
          <span className="text-muted-foreground ml-auto font-mono text-[0.625rem]">day {i * 2 + (i ? 1 : 0)}</span>
        </motion.div>
      ))}
    </div>
  );
}

function DrawnChart() {
  const ref = useRef<SVGSVGElement>(null);
  const inView = useInView(ref, { margin: "-15%" });
  return (
    <svg ref={ref} viewBox="0 0 320 130" className="w-full" role="img" aria-label="Example chart shape, not real data">
      {[30, 70, 110].map((y) => (<path key={y} d={`M0 ${y}H320`} stroke="var(--border)" />))}
      <motion.path d="M0 110C40 106 60 100 90 96S140 92 170 70S230 60 260 38S300 24 320 18" fill="none" stroke="var(--primary)" strokeWidth="3" strokeLinecap="round" initial={{ pathLength: 0 }} animate={{ pathLength: inView ? 1 : 0 }} transition={{ duration: 1.8, ease: "easeInOut" }} style={{ filter: "drop-shadow(0 0 8px rgb(184 242 78 / .6))" }} />
      <text x="4" y="14" fontSize="8" fill="var(--muted-foreground)" fontFamily="var(--font-geist-mono)">example shape only</text>
    </svg>
  );
}

function EvidenceFlipper() {
  const labels = [
    ["Verified", "bg-forest-soft text-forest-ink"],
    ["Reported", "bg-slate-soft text-slate-ink"],
    ["Assumption", "bg-amber-soft text-amber-ink"],
    ["Hypothesis", "bg-clay-soft text-clay-ink"],
  ];
  const [i, setI] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setI((n) => (n + 1) % labels.length), 1700);
    return () => clearInterval(id);
  }, [labels.length]);
  return (
    <div className="h-14" style={{ perspective: 500 }} aria-hidden>
      <AnimatePresence mode="wait">
        <motion.span key={i} initial={{ rotateX: -90, opacity: 0 }} animate={{ rotateX: 0, opacity: 1 }} exit={{ rotateX: 90, opacity: 0 }} transition={{ duration: 0.2 }} className={cn("font-display inline-block rounded-xl px-5 py-2.5 text-2xl font-semibold", labels[i][1])}>
          {labels[i][0]}
        </motion.span>
      </AnimatePresence>
    </div>
  );
}

function WorkspaceStack() {
  return (
    <motion.div className="group relative h-32 w-52" initial="rest" whileHover="fan" animate="rest" aria-hidden>
      {["Client C", "Client B", "Client A"].map((name, i) => (
        <motion.div
          key={name}
          variants={{ rest: { y: i * 15, rotate: 0, x: 0 }, fan: { y: i * 8, rotate: (i - 1) * 9, x: (i - 1) * 34 } }}
          transition={{ type: "spring", stiffness: 300, damping: 20 }}
          className={cn("absolute inset-x-0 top-0 h-24 rounded-xl border p-3 font-mono text-xs", i === 2 ? "bg-primary text-primary-foreground border-primary" : "bg-muted text-muted-foreground")}
        >
          {name}
        </motion.div>
      ))}
    </motion.div>
  );
}

export function Bento() {
  return (
    <div className="grid gap-4 md:grid-cols-6">
      <Tile className="md:col-span-3" title="Competitor Intelligence" body="Public pages only. If pricing isn't published, it says unavailable. It doesn't guess."><Radar /></Tile>
      <Tile className="md:col-span-3" title="Analytics" body="Your KPIs, entered by you. Trends and goal progress are calculated from those numbers and nothing else."><DrawnChart /></Tile>
      <Tile className="md:col-span-2" title="Pricing & Monetization" body="Review tiers, packaging and upsells, adapted to your model."><Tiers /></Tile>
      <Tile className="md:col-span-2" title="Onboarding & Retention" body="Find friction, then write the sequences that keep customers."><EmailStream /></Tile>
      <Tile className="md:col-span-2" title="Evidence labels" body="Every finding shows where it came from."><EvidenceFlipper /></Tile>
      <Tile className="md:col-span-6 md:min-h-64" title="One workspace per client" body="Agencies get separate workspaces, each with its own isolated data and context. Hover to fan them out."><WorkspaceStack /></Tile>
    </div>
  );
}
