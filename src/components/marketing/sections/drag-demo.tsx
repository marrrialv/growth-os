"use client";

import { AnimatePresence, motion } from "motion/react";
import { GripVertical, RotateCcw } from "lucide-react";
import { useRef, useState } from "react";
import { Sprout } from "@/components/sprout";
import { leafBurst } from "@/lib/confetti";
import { cn } from "@/lib/utils";

const RECS = [
  { id: "hero", title: "Rewrite the homepage headline", tag: "High" },
  { id: "signup", title: "Let people try it before setup", tag: "High" },
  { id: "proof", title: "Add a product screenshot above the fold", tag: "Medium" },
];

/** Drag a recommendation onto the board. Buttons offer the same action without dragging. */
export function DragDemo() {
  const board = useRef<HTMLDivElement>(null);
  const [tasks, setTasks] = useState<string[]>([]);
  const [over, setOver] = useState(false);
  const open = RECS.filter((r) => !tasks.includes(r.id));

  const within = (x: number, y: number) => {
    const box = board.current?.getBoundingClientRect();
    return Boolean(box && x >= box.left && x <= box.right && y >= box.top && y <= box.bottom);
  };

  const accept = (id: string, x: number, y: number) => {
    setTasks((t) => [...t, id]);
    leafBurst(x, y);
  };

  return (
    <div className="grid gap-4 md:grid-cols-2">
      <div className="panel p-3 md:p-4">
        <p className="section-label px-1 pb-3">Recommendations</p>
        <div className="min-h-64 space-y-2">
          <AnimatePresence>
            {open.map((rec) => (
              <motion.div
                key={rec.id}
                layout
                drag
                dragSnapToOrigin
                dragElastic={0.2}
                dragMomentum={false}
                whileDrag={{ scale: 1.05, rotate: -2, zIndex: 30, cursor: "grabbing" }}
                whileHover={{ y: -2 }}
                exit={{ opacity: 0, scale: 0.8 }}
                onDrag={(_, info) => setOver(within(info.point.x - window.scrollX, info.point.y - window.scrollY))}
                onDragEnd={(_, info) => {
                  const x = info.point.x - window.scrollX;
                  const y = info.point.y - window.scrollY;
                  setOver(false);
                  if (within(x, y)) accept(rec.id, x, y);
                }}
                className="bg-popover relative flex cursor-grab touch-none items-center gap-2 rounded-xl border p-3 shadow-[var(--shadow-panel)]"
              >
                <GripVertical className="text-muted-foreground size-4 shrink-0" />
                <span className="min-w-0 flex-1 text-sm">{rec.title}</span>
                <span className={cn("rounded-md px-1.5 py-0.5 text-[0.6875rem] font-medium", rec.tag === "High" ? "bg-amber-soft text-amber-ink" : "bg-slate-soft text-slate-ink")}>{rec.tag}</span>
                <button
                  onClick={(e) => accept(rec.id, e.clientX, e.clientY)}
                  onPointerDown={(e) => e.stopPropagation()}
                  aria-label={`Add ${rec.title} to tasks`}
                  className="text-muted-foreground hover:text-primary font-mono text-xs transition-colors"
                >
                  add
                </button>
              </motion.div>
            ))}
          </AnimatePresence>
          {open.length === 0 && (
            <motion.div initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} className="flex flex-col items-center gap-2 py-8 text-center">
              <Sprout size={56} mood="happy" />
              <p className="text-sm">Inbox zero. Sprout approves.</p>
              <button onClick={() => setTasks([])} className="text-muted-foreground hover:text-foreground inline-flex items-center gap-1 text-xs"><RotateCcw className="size-3" /> Again</button>
            </motion.div>
          )}
        </div>
      </div>

      <div
        ref={board}
        className={cn("rounded-xl border-2 border-dashed p-3 transition-colors duration-150 md:p-4", over ? "border-primary bg-forest-soft" : "border-input")}
      >
        <p className="section-label px-1 pb-3">To do</p>
        <div className="min-h-64 space-y-2">
          {tasks.length === 0 && <p className="text-muted-foreground py-20 text-center font-mono text-xs">drop it here</p>}
          <AnimatePresence>
            {tasks.map((id) => {
              const rec = RECS.find((r) => r.id === id)!;
              return (
                <motion.div key={id} layout initial={{ opacity: 0, scale: 0.7, y: -12 }} animate={{ opacity: 1, scale: 1, y: 0 }} transition={{ type: "spring", stiffness: 480, damping: 22 }} className="bg-card flex items-center gap-2 rounded-xl border p-3">
                  <span className="border-input size-4 shrink-0 rounded-full border" />
                  <span className="text-sm">{rec.title}</span>
                </motion.div>
              );
            })}
          </AnimatePresence>
        </div>
      </div>
    </div>
  );
}
