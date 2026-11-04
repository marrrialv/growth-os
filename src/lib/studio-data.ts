import "server-only";
import type { Db } from "@/lib/db";
import type { GeneratedAsset, RecommendationRow } from "@/lib/domain";

/** Loads a studio's saved outputs, the selected one, and current recommendation states. */
export async function loadStudio(db: Db, workspaceId: string, module: string, assetId?: string) {
  const history = await db.select<GeneratedAsset>("generated_assets", {
    where: { workspace_id: workspaceId, module },
    order: [{ column: "created_at", ascending: false }],
    limit: 30,
  });
  const selected = history.find((a) => a.id === assetId) ?? (assetId ? null : history[0] ?? null);
  const recStatuses = await loadRecStatuses(db, workspaceId, module);
  return { history, selected, recStatuses };
}

export async function loadRecStatuses(db: Db, workspaceId: string, module: string) {
  const rows = await db.select<RecommendationRow>("recommendations", {
    where: { workspace_id: workspaceId, source_module: module },
    columns: ["id", "status", "task_id"],
    limit: 500,
  });
  return Object.fromEntries(rows.map((r) => [r.id, { status: r.status, task_id: r.task_id }]));
}
