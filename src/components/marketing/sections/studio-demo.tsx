"use client";

import { motion, useInView } from "motion/react";
import { Mail, Megaphone, Search, Video } from "lucide-react";
import { useRef, useState } from "react";
import { useTypewriter } from "../fx";
import { cn } from "@/lib/utils";

const FORMATS = [
  { id: "meta", label: "Meta ad", icon: Megaphone },
  { id: "google", label: "Google ad", icon: Search },
  { id: "email", label: "Email", icon: Mail },
  { id: "hook", label: "Video hook", icon: Video },
] as const;

const TONES = ["Warm", "Direct", "Bold"] as const;

type Format = (typeof FORMATS)[number]["id"];
type Tone = (typeof TONES)[number];

const COPY: Record<Format, Record<Tone, string>> = {
  meta: {
    Warm: "Your studio has more wall than you think.\n\nShelving that fits the room you actually have, one panel at a time.\n\nDesign your wall →",
    Direct: "Small apartment. Too many books.\n\nModular shelves that click together in minutes. No drilling plan needed.\n\nBuild yours →",
    Bold: "Stop buying furniture for a bigger home you don't have.\n\nShelves for the room you're in right now.\n\nStart small →",
  },
  google: {
    Warm: "Shelves Made For Small Rooms\nGrow One Panel At A Time\nDesign Your Wall In Minutes",
    Direct: "Modular Shelving For Renters\nNo Drilling Plan Needed\nStarter Kits Available",
    Bold: "Your Wall Can Do More\nSmall Space, Big Library\nBuild It Your Way",
  },
  email: {
    Warm: "Subject: A little more room\n\nHi [first name],\n\nMost people underestimate their walls. Here's how to fit a whole library in the corner you've been ignoring…",
    Direct: "Subject: Three layouts for small rooms\n\nHi [first name],\n\nPick the layout that matches your space. Each one links straight to the parts you need…",
    Bold: "Subject: Your bookshelf is lying to you\n\nHi [first name],\n\nIt says you're out of room. You aren't. Here's the proof, in your own apartment…",
  },
  hook: {
    Warm: "\"This corner was doing nothing. Watch what happens next.\"",
    Direct: "\"Three shelves. Five minutes. No drill plan.\"",
    Bold: "\"You don't need a bigger apartment. You need this.\"",
  },
};

/** A hands-on taste of the studio. The copy is prewritten for a fictional store, and the page says so. */
export function StudioDemo() {
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { once: true, margin: "-20%" });
  const [format, setFormat] = useState<Format>("meta");
  const [tone, setTone] = useState<Tone>("Warm");
  const { typed, done } = useTypewriter(COPY[format][tone], inView);

  return (
    <div ref={ref} className="panel overflow-hidden" style={{ boxShadow: "var(--shadow-float)" }}>
      <div className="flex flex-wrap items-center justify-between gap-3 border-b p-3">
        <div className="bg-muted flex flex-wrap rounded-xl p-1">
          {FORMATS.map((f) => (
            <button key={f.id} onClick={() => setFormat(f.id)} aria-pressed={format === f.id} className={cn("relative flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[0.8125rem] transition-colors", format !== f.id && "text-muted-foreground hover:text-foreground")}>
              {format === f.id && <motion.span layoutId="studio-format" transition={{ type: "spring", stiffness: 420, damping: 30 }} className="bg-card absolute inset-0 rounded-lg shadow-sm" />}
              <f.icon className="relative size-3.5" />
              <span className="relative">{f.label}</span>
            </button>
          ))}
        </div>
        <div className="flex items-center gap-1" role="group" aria-label="Tone">
          {TONES.map((t) => (
            <button key={t} onClick={() => setTone(t)} aria-pressed={tone === t} className={cn("rounded-full border px-3 py-1 font-mono text-xs transition-all active:scale-95", tone === t ? "border-primary bg-forest-soft text-forest-ink" : "text-muted-foreground hover:text-foreground")}>
              {t}
            </button>
          ))}
        </div>
      </div>
      <div className="grid-lines relative min-h-72 p-5 md:p-7">
        <p className={cn("text-[1.0625rem] leading-relaxed whitespace-pre-wrap md:text-xl", !done && "type-caret")}>{typed}</p>
      </div>
      <p className="text-muted-foreground border-t px-4 py-2.5 font-mono text-[0.6875rem]">Sample copy for a fictional store. In the app, drafts come from your own business context.</p>
    </div>
  );
}
