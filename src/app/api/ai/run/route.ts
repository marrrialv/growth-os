import { NextResponse } from "next/server";
import * as Sentry from "@sentry/nextjs";
import { z } from "zod";
import { runWorkflow } from "@/lib/ai/run";
import { type RunEvent, WorkflowError } from "@/lib/ai/types";
import { loadWorkspaceContext } from "@/lib/workspace";

export const maxDuration = 300;

const Body = z.object({ workflow: z.string().max(60), input: z.unknown() });

/** Streams NDJSON progress events, so the UI can show real stages of long-running analysis. */
export async function POST(request: Request) {
  const ctx = await loadWorkspaceContext();
  if (ctx === "no-user") return NextResponse.json({ error: "Please sign in again." }, { status: 401 });
  if (ctx === "no-workspace" || !ctx.business) return NextResponse.json({ error: "Set up your business first." }, { status: 400 });
  if (ctx.role === "viewer") return NextResponse.json({ error: "You have view-only access to this workspace." }, { status: 403 });

  const parsed = Body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid request." }, { status: 400 });

  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      const send = (event: RunEvent) => controller.enqueue(encoder.encode(`${JSON.stringify(event)}\n`));
      try {
        const result = await runWorkflow(
          parsed.data.workflow,
          parsed.data.input ?? {},
          { db: ctx.db, workspaceId: ctx.workspace.id, userId: ctx.user.id, business: ctx.business!, plan: ctx.plan },
          send,
        );
        send({ type: "done", result });
      } catch (error) {
        if (error instanceof WorkflowError) {
          send({ type: "error", message: error.message, code: error.code });
        } else {
          console.error("Workflow failed:", error);
          Sentry.captureException(error);
          send({ type: "error", message: "Something went wrong on our side. No credits were used.", code: "unknown" });
        }
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: { "Content-Type": "application/x-ndjson", "Cache-Control": "no-store", "X-Accel-Buffering": "no" },
  });
}
