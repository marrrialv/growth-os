import type { Metadata } from "next";
import { PageHeader } from "@/components/app/primitives";
import { StrategistClient, type MessageRow, type ThreadRow } from "@/components/app/strategist-client";
import { buildBusinessContext } from "@/lib/context/engine";
import { loadRecStatuses } from "@/lib/studio-data";
import { requireWorkspace } from "@/lib/workspace";

export const metadata: Metadata = { title: "Growth Strategist" };

export default async function StrategistPage({ searchParams }: { searchParams: Promise<{ thread?: string; ask?: string }> }) {
  const { db, workspace, business } = await requireWorkspace();
  const { thread, ask } = await searchParams;
  const threads = await db.select<ThreadRow>("strategist_threads", {
    where: { workspace_id: workspace.id },
    order: [{ column: "updated_at", ascending: false }],
    limit: 40,
  });
  const threadId = threads.some((t) => t.id === thread) ? thread! : null;
  const messages = threadId
    ? await db.select<MessageRow>("strategist_messages", {
        where: { thread_id: threadId, workspace_id: workspace.id },
        order: [{ column: "created_at" }],
        limit: 200,
      })
    : [];
  const [recStatuses, context] = await Promise.all([
    loadRecStatuses(db, workspace.id, "strategist"),
    buildBusinessContext(db, workspace.id, business!, ["profile", "goals", "audit", "competitors", "metrics", "plan", "tasks"]),
  ]);
  return (
    <>
      <PageHeader title="Growth Strategist" description="Ask about your business. Answers draw on your audits, goals, metrics and plans, and state their assumptions." />
      <StrategistClient
        key={threadId ?? "new"}
        threads={threads}
        threadId={threadId}
        messages={messages}
        recStatuses={recStatuses}
        initialQuestion={ask ?? null}
        knowledge={context.sources.map((s) => s.label)}
      />
    </>
  );
}
