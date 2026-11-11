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
    Warm: "You did the work. Getting paid shouldn't be a second job.\n\nNudgebill sends friendly payment reminders for you, so you never have to write the awkward email.\n\nSend your first invoice →",
    Direct: "Freelancer? Late invoices?\n\nNudgebill reminds clients before and after the due date, automatically. Set it up once.\n\nTry it free →",
    Bold: "Stop chasing clients for money you already earned.\n\nLet the reminders do the chasing.\n\nStart free →",
  },
  google: {
    Warm: "Get Paid Without The Chasing\nPolite Reminders, Sent For You\nSend Your First Invoice Today",
    Direct: "Invoicing For Freelancers\nAutomatic Payment Reminders\nTry It Free",
    Bold: "Stop Chasing Late Payments\nYour Invoices, On Autopilot\nFewer Awkward Money Emails",
  },
  email: {
    Warm: "Subject: Your first invoice, in two minutes\n\nHi [first name],\n\nWelcome to Nudgebill. The quickest way to see how it works is to send one real invoice. Here's how…",
    Direct: "Subject: Three reminder schedules to try\n\nHi [first name],\n\nPick the one that matches how your clients pay. Each one takes a single click to turn on…",
    Bold: "Subject: You're too polite about money\n\nHi [first name],\n\nWaiting and hoping isn't a payment plan. Here's a better one, and it takes a minute to set up…",
  },
  hook: {
    Warm: "\"Here's what happens when an invoice goes unpaid.\"",
    Direct: "\"Three reminders. Zero awkward emails.\"",
    Bold: "\"Your client didn't forget. They're waiting for a nudge.\"",
  },
};

/** A hands-on taste of the studio. The copy is prewritten for a fictional app, and the page says so. */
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
      <p className="text-muted-foreground border-t px-4 py-2.5 font-mono text-[0.6875rem]">Sample copy for a fictional app. In the app, drafts come from your own business context.</p>
    </div>
  );
}
