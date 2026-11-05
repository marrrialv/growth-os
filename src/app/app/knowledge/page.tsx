import type { Metadata } from "next";
import { KnowledgeClient } from "@/components/app/knowledge-client";
import { PageHeader } from "@/components/app/primitives";
import type { Decision, KnowledgeItem } from "@/lib/domain";
import { isStale } from "@/lib/knowledge";
import { requireWorkspace } from "@/lib/workspace";

export const metadata: Metadata = { title: "Business Knowledge" };

export default async function KnowledgePage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const { db, workspace, role } = await requireWorkspace();
  const { tab } = await searchParams;
  const [items, decisions] = await Promise.all([
    db.select<KnowledgeItem>("knowledge_items", { where: { workspace_id: workspace.id }, order: [{ column: "observed_at", ascending: false }], limit: 500 }),
    db.select<Decision>("decisions", { where: { workspace_id: workspace.id }, order: [{ column: "created_at", ascending: false }], limit: 100 }),
  ]);
  return (
    <>
      <PageHeader title="Business Knowledge" description="Everything Growth OS knows about your business, where it came from and how sure it is. Fix anything that's wrong, and every module picks up the change." />
      <KnowledgeClient
        items={items.map((item) => ({ ...item, stale: isStale(item) }))}
        decisions={decisions}
        tab={tab === "decisions" ? "decisions" : "facts"}
        canEdit={role !== "viewer"}
      />
    </>
  );
}
