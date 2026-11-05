"use client";

import type { ViewBlock } from "@/lib/ai/views";
import { StructuredView } from "./structured-view";

/** Shared reports show recommendations as plain text: their buttons need a workspace. */
export function ReadOnlyReport({ blocks, output, recommendations }: { blocks: ViewBlock[]; output: Record<string, unknown>; recommendations: { title: string; what: string; why: string }[] }) {
  return (
    <div className="space-y-7">
      <StructuredView blocks={blocks} output={output} />
      {recommendations.length > 0 && (
        <section>
          <h3 className="section-label mb-2.5">Recommendations</h3>
          <ul className="panel divide-y">
            {recommendations.map((rec, i) => (
              <li key={i} className="px-4 py-3 text-[0.8125rem] leading-relaxed">
                <p className="font-medium">{rec.title}</p>
                <p>{rec.what}</p>
                {rec.why && <p className="text-muted-foreground text-xs">{rec.why}</p>}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
