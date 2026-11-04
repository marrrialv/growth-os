import type { Metadata } from "next";
import { LaunchPath } from "@/components/app/launch-path";
import { PageHeader } from "@/components/app/primitives";
import type { GeneratedAsset } from "@/lib/domain";
import { requireWorkspace } from "@/lib/workspace";

export const metadata: Metadata = { title: "Launch Path" };

export default async function LaunchPage() {
  const { db, workspace } = await requireWorkspace();
  const [asset] = await db.select<GeneratedAsset>("generated_assets", {
    where: { workspace_id: workspace.id, module: "launch" },
    order: [{ column: "created_at", ascending: false }],
    limit: 1,
  });
  const ids = (asset?.content as { phases?: { steps: { task_id: string }[] }[] } | undefined)?.phases?.flatMap((p) => p.steps.map((s) => s.task_id)) ?? [];
  const done = ids.length
    ? await db.select<{ id: string }>("tasks", { where: { workspace_id: workspace.id, id: ids, status: "done" }, columns: ["id"] })
    : [];
  return (
    <>
      <PageHeader title="Launch Path" description="New to marketing? Start here. What to do first, in order, in plain English." />
      <LaunchPath key={asset?.id ?? "new"} asset={asset ?? null} doneTasks={done.map((t) => t.id)} />
    </>
  );
}
