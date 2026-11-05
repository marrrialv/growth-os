import { Activity } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader, TimeAgo } from "@/components/app/primitives";
import type { ActivityRow } from "@/lib/domain";
import { requireWorkspace } from "@/lib/workspace";

export const metadata: Metadata = { title: "Activity" };

export default async function ActivityPage() {
  const { db, workspace } = await requireWorkspace();
  const rows = await db.select<ActivityRow>("activity_log", { where: { workspace_id: workspace.id }, order: [{ column: "created_at", ascending: false }], limit: 200 });
  return (
    <>
      <PageHeader title="Activity" description="What's happened in this workspace, and who did it." />
      {rows.length === 0 ? (
        <div className="flex flex-col items-center rounded-xl border border-dashed px-6 py-14 text-center">
          <Activity className="text-muted-foreground size-5" />
          <p className="font-display mt-3 text-lg font-semibold tracking-tight">Nothing yet</p>
          <p className="text-muted-foreground mt-1 max-w-sm text-[0.8125rem] leading-relaxed">Completed tasks, new campaigns, decisions and automation runs will appear here.</p>
        </div>
      ) : (
        <ul className="panel divide-y">
          {rows.map((row) => {
            const body = (
              <>
                <span className="min-w-0 flex-1 text-[0.8125rem] leading-snug"><span className="font-medium">{row.actor_label || "Automation"}</span> {row.summary}</span>
                <span className="text-muted-foreground shrink-0 text-xs"><TimeAgo date={row.created_at} /></span>
              </>
            );
            return (
              <li key={row.id}>
                {row.href ? <Link href={row.href} className="hover:bg-muted/50 flex items-start gap-3 px-4 py-2.5 transition-colors">{body}</Link> : <div className="flex items-start gap-3 px-4 py-2.5">{body}</div>}
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
