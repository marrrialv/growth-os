"use client";

import { Send } from "lucide-react";
import { useEffect, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { addComment, listComments } from "@/lib/actions/team";
import type { CommentRow } from "@/lib/domain";
import { TimeAgo, toastAction } from "./primitives";

/** A notes thread attached to any workspace item. */
export function Comments({ entityType, entityId }: { entityType: string; entityId: string }) {
  const [comments, setComments] = useState<CommentRow[] | null>(null);
  const [body, setBody] = useState("");
  const [pending, start] = useTransition();

  useEffect(() => {
    let live = true;
    void listComments(entityType, entityId).then((result) => {
      if (live) setComments(result.ok ? result.data : []);
    });
    return () => {
      live = false;
    };
  }, [entityType, entityId]);

  return (
    <section aria-label="Comments" className="space-y-2">
      <p className="section-label">Comments</p>
      {comments === null ? (
        <div className="shimmer h-8 rounded-lg" aria-hidden />
      ) : comments.length > 0 ? (
        <ul className="space-y-2">
          {comments.map((c) => (
            <li key={c.id} className="bg-muted/50 rounded-lg px-3 py-2 text-[0.8125rem] leading-relaxed">
              <span className="text-muted-foreground block text-xs">{c.author_label} · <TimeAgo date={c.created_at} /></span>
              <span className="whitespace-pre-wrap">{c.body}</span>
            </li>
          ))}
        </ul>
      ) : null}
      <div className="flex items-end gap-2">
        <Textarea aria-label="Add a comment" rows={1} value={body} onChange={(e) => setBody(e.target.value)} placeholder="Add a comment…" className="min-h-9" />
        <Button
          type="button"
          size="icon"
          variant="outline"
          aria-label="Post comment"
          disabled={pending || !body.trim()}
          onClick={() =>
            start(async () => {
              const { ok, data } = await toastAction(addComment(entityType, entityId, body));
              if (ok && data) {
                setComments((all) => [...(all ?? []), data]);
                setBody("");
              }
            })
          }
        >
          <Send />
        </Button>
      </div>
    </section>
  );
}
