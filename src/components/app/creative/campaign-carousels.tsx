"use client";

import { GalleryHorizontalEnd, Plus } from "lucide-react";
import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import type { FormatId } from "@/lib/creative/types";
import { cn } from "@/lib/utils";
import { TimeAgo } from "../primitives";
import { FormatBadge, aspect } from "./shared";

export type CampaignCarousel = { id: string; name: string; format: FormatId; thumbnail: string; status: string; updated_at: string };

/** The campaign's carousels from the Creative Studio, with a shortcut to start one for it. */
export function CampaignCarousels({ campaignId, carousels, canCreate }: { campaignId: string; carousels: CampaignCarousel[]; canCreate: boolean }) {
  return (
    <section className="panel p-4">
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 className="text-sm font-medium">Carousels <span className="text-muted-foreground font-normal tabular-nums">{carousels.length}</span></h2>
        {canCreate && <Link href={`/app/creative/new?campaign=${campaignId}`} className={buttonVariants({ size: "sm", variant: "outline" })}><Plus /> New carousel</Link>}
      </div>
      {carousels.length === 0 ? (
        <p className="text-muted-foreground flex items-center justify-center gap-2 rounded-xl border border-dashed px-4 py-6 text-center text-[0.8125rem]"><GalleryHorizontalEnd className="size-4" /> No carousels for this campaign yet.</p>
      ) : (
        <ul className="grid grid-cols-3 gap-3 sm:grid-cols-4 lg:grid-cols-6">
          {carousels.map((c) => (
            <li key={c.id}>
              <Link href={`/app/creative/${c.id}`} className="group block">
                <span className={cn("bg-muted relative block overflow-hidden rounded-lg border transition-transform group-hover:-translate-y-0.5")} style={{ aspectRatio: aspect(c.format) }}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {c.thumbnail && <img src={c.thumbnail} alt="" className="size-full object-cover" />}
                  <FormatBadge format={c.format} className="bg-background/85 text-foreground absolute top-1.5 left-1.5" />
                </span>
                <span className="mt-1 block truncate text-xs font-medium">{c.name}</span>
                <span className="text-muted-foreground block text-[0.6875rem]">{c.status === "ready" ? "Ready · " : ""}<TimeAgo date={c.updated_at} /></span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
