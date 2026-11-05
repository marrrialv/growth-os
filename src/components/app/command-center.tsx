import { AlertTriangle, ArrowRight, CircleCheck, Lightbulb, ListTodo, TrendingDown } from "lucide-react";
import Link from "next/link";
import { cn } from "@/lib/utils";

export type AttentionItem = { text: string; detail?: string; href: string };

function Column({ title, icon: Icon, tone, items, empty, className }: { title: string; icon: React.ComponentType<{ className?: string }>; tone?: string; items: AttentionItem[]; empty: string; className?: string }) {
  return (
    <section className={cn("bg-card min-w-0 p-4", className)}>
      <h2 className="flex items-center gap-1.5 text-[0.8125rem] font-medium"><Icon className={cn("size-3.5", tone)} /> {title}{items.length > 0 && <span className="text-muted-foreground font-normal tabular-nums">{items.length}</span>}</h2>
      {items.length === 0 ? (
        <p className="text-muted-foreground mt-2 text-xs leading-relaxed">{empty}</p>
      ) : (
        <ul className="mt-2 space-y-1">
          {items.slice(0, 5).map((item, i) => (
            <li key={i}>
              <Link href={item.href} className="hover:bg-muted/60 group -mx-1.5 flex items-start gap-2 rounded-md px-1.5 py-1 transition-colors">
                <span className="min-w-0 flex-1">
                  <span className="line-clamp-2 block text-[0.8125rem] leading-snug">{item.text}</span>
                  {item.detail && <span className="text-muted-foreground line-clamp-1 block text-xs">{item.detail}</span>}
                </span>
                <ArrowRight className="text-muted-foreground mt-0.5 size-3 shrink-0 opacity-0 transition-opacity group-hover:opacity-100" />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** The daily view: what needs you, what's moving, and what to do next. Everything comes from saved rows. */
export function CommandCenter({ attention, working, notWorking, doNext, opportunities, hasMetrics }: { attention: AttentionItem[]; working: AttentionItem[]; notWorking: AttentionItem[]; doNext: AttentionItem[]; opportunities: AttentionItem[]; hasMetrics: boolean }) {
  const noData = hasMetrics ? "Nothing to show between your last two periods." : "Add numbers in Analytics to see this.";
  return (
    <div className="grid gap-px overflow-hidden rounded-xl border bg-border md:grid-cols-2 xl:grid-cols-[1.2fr_1.2fr_1fr_1fr_1.2fr]" aria-label="Command center">
      <Column title="Needs attention" icon={AlertTriangle} tone="text-amber-ink" items={attention} empty="Nothing is waiting on you." />
      <Column title="Do next" icon={ListTodo} tone="text-primary" items={doNext} empty="No open tasks. Turn a recommendation into one." />
      <Column title="Working" icon={CircleCheck} tone="text-primary" items={working} empty={noData} />
      <Column title="Not working" icon={TrendingDown} tone="text-destructive" items={notWorking} empty={noData} />
      <Column title="Biggest opportunities" icon={Lightbulb} tone="text-primary" items={opportunities} empty="Run an audit or ask the Strategist to find some." />
    </div>
  );
}
