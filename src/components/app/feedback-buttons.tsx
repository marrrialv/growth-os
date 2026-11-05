"use client";

import { ThumbsDown, ThumbsUp } from "lucide-react";
import { useState, useTransition } from "react";
import { rateGeneration } from "@/lib/actions/platform";
import { cn } from "@/lib/utils";
import { toastAction } from "./primitives";

/** Lets people say whether a result was useful. Ratings are stored per generation, to judge prompts and models. */
export function FeedbackButtons({ generationId }: { generationId: string }) {
  const [rating, setRating] = useState<"up" | "down" | null>(null);
  const [pending, start] = useTransition();
  const rate = (value: "up" | "down") =>
    start(async () => {
      const { ok } = await toastAction(rateGeneration(generationId, value));
      if (ok) setRating(value);
    });
  return (
    <span className="text-muted-foreground inline-flex items-center gap-1 text-xs">
      {rating ? "Thanks for telling us." : "Useful?"}
      {([["up", ThumbsUp, "Useful"], ["down", ThumbsDown, "Not useful"]] as const).map(([value, Icon, label]) => (
        <button key={value} type="button" disabled={pending} aria-label={label} aria-pressed={rating === value} onClick={() => rate(value)} className={cn("hover:text-foreground hover:bg-muted rounded p-1 transition-colors", rating === value && "text-primary")}>
          <Icon className="size-3.5" />
        </button>
      ))}
    </span>
  );
}
