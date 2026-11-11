"use client";

import { AnimatePresence, motion } from "motion/react";
import { Camera, ChevronLeft, ChevronRight, Eye, ListChecks, PenLine } from "lucide-react";
import { useState } from "react";
import { cn } from "@/lib/utils";

const SLIDES = [
  { bg: "#f3efe4", ink: "#1c211b", title: "You did the work. Why are you still waiting to get paid?", note: "Slide 1: the hook. Big text, plain background.", show: "Large headline over a soft cream background", say: "You did the work. Why are you still waiting to get paid?" },
  { bg: "#b8f24e", ink: "#10160a", title: "The awkward follow-up email", note: "Slide 2: name the problem.", show: "A half-written email that starts \"Just checking in…\"", say: "The awkward follow-up email" },
  { bg: "#1c241d", ink: "#f2f6ea", title: "Remind before it's late, not after", note: "Slide 3: the idea. One line only.", show: "A simple timeline: due date, with reminders before and after it", say: "Remind before it's late, not after" },
  { bg: "#ff8a3d", ink: "#1c1208", title: "Three nudges. Zero awkward emails.", note: "Slide 4: make it feel easy.", show: "Screenshot of the reminder schedule, with one switch turned on", say: "Three nudges. Zero awkward emails." },
  { bg: "#f3efe4", ink: "#1c211b", title: "Save this for your next invoice", note: "Slide 5: ask for one small thing.", show: "Your logo, small, under one line of text", say: "Save this for your next invoice" },
];

const TABS = [
  { id: "pov", label: "Point of view", icon: Eye, title: "A freelancer who's been there", body: "Write every slide as if you're messaging one freelancer who's owed money right now. Use \"you\". Never say \"users\". No face on camera needed." },
  { id: "image", label: "Images", icon: Camera, title: "Screenshots, not stock photos", body: "Use real screenshots of your app, cropped to one thing per slide. Keep plenty of empty space so they read on a phone. Avoid stock photos of people shaking hands." },
  { id: "writing", label: "Writing", icon: PenLine, title: "One idea per slide", body: "Keep it under 12 words a slide, and large enough to read on a phone. Caption: \"What's the longest you've waited for an invoice to be paid?\" A question gets replies." },
  { id: "todo", label: "To-do list", icon: ListChecks, title: "About 45 minutes, start to finish", body: "Take 2 screenshots of your app. Lay out 5 slides using one template. Paste the caption. Post on Tuesday morning. Reply to every comment that day." },
] as const;

/** An interactive example of one post from the Content Planner. It's labeled as using a fictional app. */
export function BlueprintDemo() {
  const [slide, setSlide] = useState(0);
  const [tab, setTab] = useState<(typeof TABS)[number]["id"]>("pov");
  const current = SLIDES[slide];
  const panel = TABS.find((t) => t.id === tab)!;
  const go = (delta: number) => setSlide((s) => (s + delta + SLIDES.length) % SLIDES.length);

  return (
    <div className="grid items-center gap-8 lg:grid-cols-[auto_minmax(0,1fr)] lg:gap-14">
      <div className="mx-auto w-[17rem]">
        <div className="bg-charcoal border-charcoal-line rounded-[2.25rem] border-[6px] p-1.5 shadow-[0_30px_80px_-24px_rgb(184,242,78,0.45)]">
          <div className="relative aspect-[4/5] overflow-hidden rounded-[1.65rem]">
            <AnimatePresence initial={false} mode="popLayout">
              <motion.button
                key={slide}
                type="button"
                aria-label="Next slide"
                onClick={() => go(1)}
                initial={{ x: "100%" }}
                animate={{ x: 0 }}
                exit={{ x: "-100%" }}
                transition={{ type: "spring", stiffness: 260, damping: 30 }}
                style={{ background: current.bg, color: current.ink }}
                className="absolute inset-0 flex cursor-pointer flex-col justify-end p-5 text-left"
              >
                <span className="font-display text-[1.75rem] leading-[1.05] font-semibold tracking-tight">{current.title}</span>
                <span className="mt-3 font-mono text-[0.625rem] opacity-60">{slide + 1} / {SLIDES.length}</span>
              </motion.button>
            </AnimatePresence>
          </div>
        </div>
        <div className="mt-3 flex items-center justify-center gap-3">
          <button type="button" aria-label="Previous slide" onClick={() => go(-1)} className="hover:bg-muted rounded-full border p-1.5 transition-colors active:scale-90"><ChevronLeft className="size-4" /></button>
          <div className="flex gap-1.5" aria-hidden>
            {SLIDES.map((s, i) => (<span key={s.title} className={cn("size-1.5 rounded-full transition-colors", i === slide ? "bg-primary" : "bg-input")} />))}
          </div>
          <button type="button" aria-label="Next slide" onClick={() => go(1)} className="hover:bg-muted rounded-full border p-1.5 transition-colors active:scale-90"><ChevronRight className="size-4" /></button>
        </div>
      </div>

      <div className="min-w-0">
        <p className="text-muted-foreground font-mono text-[0.6875rem]">Example post for a fictional app · LinkedIn carousel · Tuesday</p>
        <div className="panel mt-3 p-4">
          <p className="section-label">{`Slide ${slide + 1}`}</p>
          <AnimatePresence mode="wait" initial={false}>
            <motion.div key={slide} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -4 }} transition={{ duration: 0.16 }} className="mt-1.5 space-y-1 text-sm">
              <p><span className="text-muted-foreground">Show: </span>{current.show}</p>
              <p><span className="text-muted-foreground">Say: </span><span className="font-medium">{current.say}</span></p>
              <p className="text-muted-foreground text-xs">{current.note}</p>
            </motion.div>
          </AnimatePresence>
        </div>
        <div className="mt-3 flex flex-wrap gap-1.5" role="tablist">
          {TABS.map((t) => (
            <button key={t.id} role="tab" aria-selected={tab === t.id} onClick={() => setTab(t.id)} className={cn("relative flex items-center gap-1.5 rounded-xl border px-3 py-2 text-[0.8125rem] transition-colors", tab === t.id ? "border-primary" : "text-muted-foreground hover:text-foreground")}>
              {tab === t.id && <motion.span layoutId="blueprint-tab" transition={{ type: "spring", stiffness: 420, damping: 32 }} className="bg-forest-soft absolute inset-0 rounded-xl" />}
              <t.icon className="relative size-3.5" />
              <span className="relative">{t.label}</span>
            </button>
          ))}
        </div>
        <div className="panel mt-3 min-h-32 p-5">
          <AnimatePresence mode="wait" initial={false}>
            <motion.div key={tab} initial={{ opacity: 0, x: 10 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -8 }} transition={{ duration: 0.18 }}>
              <h3 className="font-display text-xl font-semibold tracking-tight">{panel.title}</h3>
              <p className="text-muted-foreground mt-1.5 leading-relaxed">{panel.body}</p>
            </motion.div>
          </AnimatePresence>
        </div>
      </div>
    </div>
  );
}
