import "server-only";
import { createHash } from "node:crypto";
import type { Db } from "@/lib/db";
import type { BusinessProfile, KnowledgeCategory, KnowledgeEvidence, KnowledgeItem } from "@/lib/domain";

export type NewKnowledge = {
  category: KnowledgeCategory;
  statement: string;
  evidence: KnowledgeEvidence;
  confidence?: "low" | "medium" | "high";
  sourceType: KnowledgeItem["source_type"];
  sourceLabel?: string;
  sourceRef?: string;
  /** Items with the same key update in place, so re-running a source doesn't create duplicates. */
  dedupeKey?: string;
};

const hash = (value: string) => createHash("sha256").update(value).digest("hex").slice(0, 24);

/** Records knowledge, refreshing an existing fact in place. Facts a person rejected stay rejected. */
export async function recordKnowledge(db: Db, workspaceId: string, items: NewKnowledge[], userId?: string) {
  for (const item of items) {
    const statement = item.statement.trim();
    if (!statement) continue;
    const dedupeKey = item.dedupeKey ?? `${item.sourceType}:${item.category}:${hash(statement)}`;
    const existing = await db.one<{ id: string; status: string }>("knowledge_items", { workspace_id: workspaceId, dedupe_key: dedupeKey });
    const fields = {
      category: item.category,
      statement: statement.slice(0, 2000),
      evidence: item.evidence,
      confidence: item.confidence ?? "medium",
      source_type: item.sourceType,
      source_label: item.sourceLabel ?? "",
      source_ref: item.sourceRef ?? "",
      observed_at: new Date().toISOString(),
    };
    if (existing) {
      await db.update("knowledge_items", { id: existing.id, workspace_id: workspaceId }, existing.status === "rejected" ? { observed_at: fields.observed_at } : { ...fields, status: "active" });
    } else {
      await db.insert("knowledge_items", { ...fields, workspace_id: workspaceId, dedupe_key: dedupeKey, created_by: userId ?? null });
    }
  }
}

/** Mirrors the owner's profile into the knowledge layer as reported information. */
export async function syncProfileKnowledge(db: Db, business: Pick<BusinessProfile, "workspace_id" | "description" | "products" | "target_audience" | "positioning" | "main_goal" | "business_model" | "performance_notes" | "challenges">, userId?: string) {
  const rows: [KnowledgeCategory, string, string][] = [
    ["business_model", "model", business.description],
    ["products", "products", business.products],
    ["audience", "audience", business.target_audience],
    ["positioning", "positioning", business.positioning],
    ["goals", "goal", business.main_goal],
    ["performance", "performance", business.performance_notes],
    ["constraints", "challenges", business.challenges?.length ? `Main challenges: ${business.challenges.join("; ")}` : ""],
  ];
  await recordKnowledge(
    db,
    business.workspace_id,
    rows.filter(([, , text]) => text?.trim()).map(([category, key, statement]) => ({
      category,
      statement,
      evidence: "reported" as const,
      confidence: "medium" as const,
      sourceType: "profile" as const,
      sourceLabel: "Business profile",
      dedupeKey: `profile:${key}`,
    })),
    userId,
  );
}

const STALE_DAYS = 90;
export const isStale = (item: Pick<KnowledgeItem, "observed_at">, now = Date.now()) => now - new Date(item.observed_at).getTime() > STALE_DAYS * 86400_000;

const EVIDENCE_ORDER: KnowledgeEvidence[] = ["verified", "observed", "reported", "estimate", "hypothesis", "recommendation"];

/** Formats knowledge for a prompt, strongest evidence first, with dates and sources. */
export function knowledgeForPrompt(items: KnowledgeItem[], limit = 40) {
  const sorted = [...items].sort((a, b) => EVIDENCE_ORDER.indexOf(a.evidence) - EVIDENCE_ORDER.indexOf(b.evidence) || b.observed_at.localeCompare(a.observed_at)).slice(0, limit);
  return sorted
    .map((k) => `- [${k.evidence}, ${k.confidence} confidence, ${k.observed_at.slice(0, 10)}${isStale(k) ? ", may be out of date" : ""}] (${k.category}) ${k.statement}${k.source_label ? ` Source: ${k.source_label}.` : ""}`)
    .join("\n");
}
