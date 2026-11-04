"use client";

import { motion } from "motion/react";
import { FileText, Library, Search } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { Input } from "@/components/ui/input";
import { cn, formatDate } from "@/lib/utils";
import { EmptyState } from "./primitives";

export type LibraryItem = { id: string; type: string; typeLabel: string; title: string; detail: string; date: string; href: string; preview: boolean };

export function LibraryClient({ items, types, initialType }: { items: LibraryItem[]; types: { id: string; label: string; count: number }[]; initialType: string }) {
  const [type, setType] = useState(initialType);
  const [query, setQuery] = useState("");
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter((i) => (type === "all" || i.type === type) && (!q || i.title.toLowerCase().includes(q) || i.detail.toLowerCase().includes(q)));
  }, [items, type, query]);

  if (items.length === 0) {
    return <EmptyState icon={Library} title="Your work will collect here" body="Audits, marketing assets, plans, competitor reports and recommendations are saved automatically." className="min-h-80 justify-center" />;
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[13rem_minmax(0,1fr)]">
      <nav aria-label="Filter by type" className="lg:sticky lg:top-20 lg:self-start">
        <ul className="flex flex-wrap gap-1 lg:block lg:space-y-px">
          {[{ id: "all", label: "Everything", count: items.length }, ...types].map((t) => (
            <li key={t.id}>
              <button onClick={() => setType(t.id)} aria-pressed={type === t.id} className={cn("relative flex w-full items-center justify-between gap-3 rounded-lg px-2.5 py-1.5 text-left text-[0.8125rem] transition-colors", type !== t.id && "text-muted-foreground hover:text-foreground hover:bg-muted/70")}>
                {type === t.id && <motion.span layoutId="library-type" className="bg-secondary absolute inset-0 rounded-lg" />}
                <span className="relative">{t.label}</span>
                <span className="text-muted-foreground relative text-xs tabular-nums">{t.count}</span>
              </button>
            </li>
          ))}
        </ul>
      </nav>
      <div className="min-w-0">
        <div className="relative mb-3">
          <Search className="text-muted-foreground absolute top-1/2 left-3 size-3.5 -translate-y-1/2" />
          <Input aria-label="Search your library" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search your library" className="pl-8.5" />
        </div>
        {filtered.length === 0 ? (
          <p className="text-muted-foreground py-10 text-center text-[0.8125rem]">Nothing matches that.</p>
        ) : (
          <ul className="panel divide-y">
            {filtered.map((item) => (
              <li key={`${item.type}-${item.id}`}>
                <Link href={item.href} className="hover:bg-muted/40 flex items-center gap-3 px-4 py-2.5 transition-colors">
                  <FileText className="text-muted-foreground size-3.5 shrink-0" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[0.8125rem] font-medium">{item.title}</span>
                    <span className="text-muted-foreground block truncate text-xs">{item.typeLabel}{item.detail ? ` · ${item.detail}` : ""}</span>
                  </span>
                  {item.preview && <span className="bg-amber-soft text-amber-ink shrink-0 rounded-md px-1.5 py-0.5 text-[0.6875rem]">Preview</span>}
                  <span className="text-muted-foreground shrink-0 text-xs tabular-nums">{formatDate(item.date, { month: "short", day: "numeric" })}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
