"use client";

import { AnimatePresence, motion } from "motion/react";
import { ArrowUp, Gavel, MessageSquarePlus, Trash2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Sprout } from "@/components/sprout";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { deleteThread } from "@/lib/actions/library";
import { useWorkflow } from "@/lib/ai/client";
import type { RecommendationT } from "@/lib/ai/schemas";
import { cn } from "@/lib/utils";
import { TimeAgo, ConfirmDialog, ContextChips, ErrorNote, PreviewBanner, WorkflowProgress, toastAction } from "./primitives";
import { FeedbackButtons } from "./feedback-buttons";
import { DecisionDialog } from "./knowledge-client";
import { RecommendationCard } from "./structured-view";
import type { RecStatuses } from "./studio";

export type ThreadRow = { id: string; title: string; updated_at: string };
export type MessageRow = {
  id: string;
  role: "user" | "assistant";
  content: string;
  is_fallback: boolean;
  structured: {
    recommendations?: RecommendationT[];
    assumptions?: string[];
    sources_used?: string[];
    follow_up_questions?: string[];
  } | null;
};

const STARTERS = [
  "What's the biggest bottleneck in my business right now?",
  "Which acquisition channel should I focus on first, and what should I stop?",
  "How could I improve my positioning?",
  "Give me three growth experiments I could run this month.",
];

export function StrategistClient({
  threads,
  threadId,
  messages,
  recStatuses,
  initialQuestion,
  knowledge,
}: {
  threads: ThreadRow[];
  threadId: string | null;
  messages: MessageRow[];
  recStatuses: RecStatuses;
  initialQuestion: string | null;
  knowledge: string[];
}) {
  const router = useRouter();
  const run = useWorkflow("strategist_chat");
  const [question, setQuestion] = useState(initialQuestion ?? "");
  const [pendingQuestion, setPendingQuestion] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deciding, setDeciding] = useState(false);
  const bottom = useRef<HTMLDivElement>(null);

  const ask = async (text: string) => {
    const message = text.trim();
    if (message.length < 2) return;
    setPendingQuestion(message);
    setQuestion("");
    const result = await run.run({ threadId, message });
    if (result?.href) {
      router.push(result.href);
      router.refresh();
    }
  };

  useEffect(() => {
    bottom.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages.length, run.status]);

  const running = run.status === "running";
  // Once the server's history includes the question, stop showing the optimistic copy.
  const lastUser = [...messages].reverse().find((m) => m.role === "user")?.content;
  const showPending = pendingQuestion && pendingQuestion !== lastUser;
  const empty = messages.length === 0 && !showPending;

  return (
    <div className="grid gap-6 lg:grid-cols-[15rem_minmax(0,1fr)]">
      <aside className="lg:sticky lg:top-20 lg:self-start">
        <Link href="/app/strategist" className="hover:bg-muted/70 mb-2 flex items-center gap-2 rounded-lg border px-2.5 py-1.5 text-[0.8125rem] font-medium transition-colors">
          <MessageSquarePlus className="size-3.5" /> New conversation
        </Link>
        {threads.length > 0 && (
          <ul className="space-y-px">
            {threads.map((t) => (
              <li key={t.id}>
                <Link href={`/app/strategist?thread=${t.id}`} className={cn("block rounded-lg px-2.5 py-1.5 transition-colors", t.id === threadId ? "bg-secondary" : "hover:bg-muted/70")}>
                  <span className="line-clamp-2 text-[0.8125rem] leading-snug">{t.title}</span>
                  <span className="text-muted-foreground block text-[0.6875rem]"><TimeAgo date={t.updated_at} /></span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </aside>

      <div className="flex min-h-[calc(100dvh-13rem)] min-w-0 flex-col">
        <div className="flex-1 space-y-6 pb-6">
          {empty && (
            <div className="animate-in fade-in slide-in-from-bottom-2 pt-4 duration-500">
              <Sprout size={60} mood="think" className="float-slow mb-4" />
              <h2 className="display text-[2.25rem]">What are you trying to figure out?</h2>
              {knowledge.length > 0 && (
                <div className="mt-4 flex flex-wrap items-center gap-1.5">
                  <span className="text-muted-foreground text-xs">Already knows:</span>
                  {knowledge.map((k) => (<span key={k} className="bg-muted rounded-md px-1.5 py-0.5 text-[0.6875rem]">{k}</span>))}
                </div>
              )}
              <ul className="mt-6 grid gap-2 sm:grid-cols-2">
                {STARTERS.map((s) => (
                  <li key={s}>
                    <button onClick={() => void ask(s)} className="panel hover:border-primary h-full w-full p-3.5 text-left text-[0.8125rem] leading-snug transition-all duration-200 hover:-translate-y-0.5 active:scale-[0.98]">
                      {s}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {messages.map((message) =>
            message.role === "user" ? (
              <div key={message.id} className="bg-charcoal text-on-charcoal ml-auto w-fit max-w-[80%] rounded-xl px-3.5 py-2 text-[0.8125rem] leading-relaxed whitespace-pre-wrap">
                {message.content}
              </div>
            ) : (
              <motion.article key={message.id} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="space-y-4">
                <PreviewBanner show={message.is_fallback} />
                <p className="prose-output">{message.content}</p>
                {(message.structured?.recommendations?.length ?? 0) > 0 && (
                  <div className="space-y-2.5">
                    <p className="section-label">Recommendations</p>
                    {message.structured!.recommendations!.map((rec, i) => (
                      <RecommendationCard key={rec.id ?? i} rec={rec} status={rec.id ? recStatuses[rec.id] : undefined} defaultOpen={i === 0} />
                    ))}
                  </div>
                )}
                {(message.structured?.assumptions?.length ?? 0) > 0 && (
                  <p className="text-muted-foreground text-xs leading-relaxed">Assumes: {message.structured!.assumptions!.join("; ")}</p>
                )}
                {(message.structured?.sources_used?.length ?? 0) > 0 && (
                  <p className="text-muted-foreground text-xs leading-relaxed">Drew on: {message.structured!.sources_used!.join(", ")}</p>
                )}
                {!running && (
                  <div className="flex flex-wrap items-center gap-2" data-no-print>
                    <Button size="sm" variant="ghost" onClick={() => setDeciding(true)}><Gavel /> Save a decision</Button>
                    {message === messages[messages.length - 1] && run.result && !run.result.isFallback && <FeedbackButtons generationId={run.result.generationId} />}
                  </div>
                )}
                {message === messages[messages.length - 1] && !running && (message.structured?.follow_up_questions?.length ?? 0) > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {message.structured!.follow_up_questions!.map((q) => (
                      <button key={q} onClick={() => void ask(q)} className="hover:bg-muted/70 rounded-lg border px-2.5 py-1 text-xs transition-colors">{q}</button>
                    ))}
                  </div>
                )}
              </motion.article>
            ),
          )}

          <AnimatePresence>
            {showPending && (running || run.status === "error") && (
              <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="bg-charcoal text-on-charcoal ml-auto w-fit max-w-[80%] rounded-xl px-3.5 py-2 text-[0.8125rem] leading-relaxed whitespace-pre-wrap">
                {pendingQuestion}
              </motion.div>
            )}
            {running && <WorkflowProgress key="progress" state={run} title="Thinking it through" />}
          </AnimatePresence>
          {run.status === "error" && <ErrorNote message={run.error!} code={run.errorCode} onRetry={pendingQuestion ? () => void ask(pendingQuestion) : undefined} />}
          {run.result && !running && <ContextChips sources={run.result.sources} />}
          <div ref={bottom} />
        </div>

        <form
          className="panel bg-card/95 sticky bottom-4 flex items-end gap-2 p-2 backdrop-blur"
          data-no-print
          onSubmit={(e) => {
            e.preventDefault();
            void ask(question);
          }}
        >
          <Textarea
            aria-label="Ask the Strategist"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                void ask(question);
              }
            }}
            rows={1}
            placeholder="Ask about your business…"
            className="max-h-40 min-h-9 resize-none border-0 bg-transparent shadow-none focus-visible:ring-0"
          />
          {threadId && (
            <Button type="button" variant="ghost" size="icon" onClick={() => setConfirmDelete(true)} aria-label="Delete conversation"><Trash2 /></Button>
          )}
          <Button type="submit" size="icon" disabled={running || question.trim().length < 2} aria-label="Send"><ArrowUp /></Button>
        </form>
        <DecisionDialog open={deciding} onOpenChange={setDeciding} threadId={threadId} />
        {threadId && (
          <ConfirmDialog
            open={confirmDelete}
            onOpenChange={setConfirmDelete}
            title="Delete this conversation?"
            body="The messages will be removed. Tasks created from it stay in place."
            onConfirm={async () => {
              const { ok } = await toastAction(deleteThread(threadId));
              if (ok) {
                router.push("/app/strategist");
                router.refresh();
              }
            }}
          />
        )}
      </div>
    </div>
  );
}
