"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { KNOWLEDGE_CATEGORIES } from "@/lib/domain";
import { recordKnowledge } from "@/lib/knowledge";
import { logActivity, workspaceForAction } from "@/lib/workspace";
import { parsePatch } from "@/lib/validation";
import { type ActionResult, safely } from "./result";

const Id = z.string().uuid();
const categories = KNOWLEDGE_CATEGORIES.map((c) => c.id) as [string, ...string[]];

export async function addKnowledge(raw: unknown): Promise<ActionResult> {
  return safely(async () => {
    const ctx = await workspaceForAction();
    const input = z.object({
      category: z.enum(categories),
      statement: z.string().trim().min(3, "Write what you know.").max(2000),
      evidence: z.enum(["verified", "reported", "estimate", "hypothesis"]).default("reported"),
      confidence: z.enum(["low", "medium", "high"]).default("medium"),
      source_label: z.string().trim().max(200).default("You"),
    }).parse(raw);
    await recordKnowledge(ctx.db, ctx.workspace.id, [{
      category: input.category as never,
      statement: input.statement,
      evidence: input.evidence,
      confidence: input.confidence,
      sourceType: "manual",
      sourceLabel: input.source_label || "You",
    }], ctx.user.id);
    revalidatePath("/app/knowledge");
    return undefined;
  });
}

export async function updateKnowledge(id: string, raw: unknown): Promise<ActionResult> {
  return safely(async () => {
    const ctx = await workspaceForAction();
    const patch = z.object({
      statement: z.string().trim().min(3).max(2000).optional(),
      status: z.enum(["active", "outdated", "rejected"]).optional(),
      confidence: z.enum(["low", "medium", "high"]).optional(),
      evidence: z.enum(["verified", "reported", "observed", "estimate", "hypothesis", "recommendation"]).optional(),
      reconfirm: z.boolean().optional(),
    }).parse(raw);
    const { reconfirm, ...fields } = patch;
    await ctx.db.update("knowledge_items", { id: Id.parse(id), workspace_id: ctx.workspace.id }, { ...fields, ...(reconfirm ? { observed_at: new Date().toISOString(), status: "active" } : {}) });
    revalidatePath("/app/knowledge");
    return undefined;
  });
}

export async function deleteKnowledge(id: string): Promise<ActionResult> {
  return safely(async () => {
    const ctx = await workspaceForAction();
    await ctx.db.remove("knowledge_items", { id: Id.parse(id), workspace_id: ctx.workspace.id });
    revalidatePath("/app/knowledge");
    return undefined;
  });
}

const DecisionFields = z.object({
  title: z.string().trim().min(2, "Name the decision.").max(200),
  decision: z.string().trim().max(3000).default(""),
  rationale: z.string().trim().max(3000).default(""),
  status: z.enum(["active", "revisit", "reversed"]).default("active"),
  revisit_on: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().default(null),
  thread_id: Id.nullable().default(null),
  recommendation_id: Id.nullable().default(null),
});

export async function createDecision(raw: unknown): Promise<ActionResult<{ id: string }>> {
  return safely(async () => {
    const ctx = await workspaceForAction();
    const input = DecisionFields.parse(raw);
    const [row] = await ctx.db.insert<{ id: string }>("decisions", { ...input, workspace_id: ctx.workspace.id, decided_by: ctx.user.id });
    await recordKnowledge(ctx.db, ctx.workspace.id, [{
      category: "constraints",
      statement: `Decision: ${input.title}${input.decision ? `. ${input.decision}` : ""}`,
      evidence: "reported",
      confidence: "high",
      sourceType: "decision",
      sourceLabel: "Decision log",
      dedupeKey: `decision:${row.id}`,
    }], ctx.user.id);
    await logActivity(ctx, { action: "decided", summary: `recorded a decision: ${input.title}`, entityType: "decision", entityId: row.id, href: "/app/knowledge?tab=decisions" });
    revalidatePath("/app/knowledge");
    return { id: row.id };
  });
}

export async function updateDecision(id: string, raw: unknown): Promise<ActionResult> {
  return safely(async () => {
    const ctx = await workspaceForAction();
    const decisionId = Id.parse(id);
    const patch = parsePatch(DecisionFields, raw);
    await ctx.db.update("decisions", { id: decisionId, workspace_id: ctx.workspace.id }, patch);
    // A reversed decision shouldn't keep steering the AI.
    if (patch.status) {
      await ctx.db.update("knowledge_items", { workspace_id: ctx.workspace.id, dedupe_key: `decision:${decisionId}` }, { status: patch.status === "reversed" ? "outdated" : "active" });
    }
    revalidatePath("/app/knowledge");
    return undefined;
  });
}
