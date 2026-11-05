import { createHash } from "node:crypto";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { LogoMark } from "@/components/logo";
import { ReadOnlyReport } from "@/components/app/read-only-report";
import { VIEWS, type ViewBlock } from "@/lib/ai/views";
import { getAdminDb } from "@/lib/db";
import { allowRequest, clientIp } from "@/lib/rate-limit";
import { formatDate, hostnameOf, isPast } from "@/lib/utils";

export const metadata: Metadata = { title: "Shared report", robots: { index: false, follow: false }, referrer: "no-referrer" };

/** Read-only report for people outside the workspace. Only the one item behind the token is ever loaded. */
export default async function SharedReportPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (!(await allowRequest(`share:${await clientIp()}`, 60, 60))) notFound();
  const admin = getAdminDb();
  const share = await admin.one<{ workspace_id: string; entity_type: string; entity_id: string; expires_at: string | null; revoked_at: string | null }>("report_shares", { token_hash: createHash("sha256").update(token).digest("hex") });
  if (!share || share.revoked_at || isPast(share.expires_at)) notFound();

  const where = { id: share.entity_id, workspace_id: share.workspace_id };
  let title = "";
  let date = "";
  let output: Record<string, unknown> = {};
  let blocks: ViewBlock[] = [];
  let isFallback = false;
  if (share.entity_type === "audit") {
    const row = await admin.one<{ url: string; report: Record<string, unknown>; created_at: string; is_fallback: boolean }>("audits", where);
    if (!row) notFound();
    title = `Website audit of ${hostnameOf(row.url)}`;
    date = row.created_at;
    output = row.report;
    blocks = VIEWS.website_audit;
    isFallback = row.is_fallback;
  } else if (share.entity_type === "competitor_report") {
    const row = await admin.one<{ title: string; report: Record<string, unknown>; created_at: string; is_fallback: boolean }>("competitor_reports", where);
    if (!row) notFound();
    title = row.title;
    date = row.created_at;
    output = row.report;
    blocks = VIEWS.competitor_compare;
    isFallback = row.is_fallback;
  } else {
    const row = await admin.one<{ title: string; content: Record<string, unknown>; created_at: string; is_fallback: boolean }>("generated_assets", where);
    if (!row) notFound();
    title = row.title;
    date = row.created_at;
    output = row.content;
    isFallback = row.is_fallback;
    blocks = [{ kind: "kv", key: "pieces", title: "Content", labelKey: "label", valueKey: "content", copy: false }];
  }
  const workspace = await admin.one<{ name: string }>("workspaces", { id: share.workspace_id });

  return (
    <main className="mx-auto max-w-3xl px-5 py-10">
      <header className="mb-8 border-b pb-5">
        <p className="text-muted-foreground text-xs">Shared by {workspace?.name} · {formatDate(date)}</p>
        <h1 className="display mt-1 text-[2rem]">{title}</h1>
        {isFallback && <p className="bg-amber-soft text-amber-ink mt-3 rounded-lg px-3 py-2 text-xs">Built from page checks and templates, without AI analysis.</p>}
      </header>
      <ReadOnlyReport blocks={blocks.filter((b) => b.kind !== "recommendations")} output={output} recommendations={(output.recommendations as { title: string; what: string; why: string }[] | undefined) ?? []} />
      <footer className="text-muted-foreground mt-12 flex items-center gap-2 border-t pt-4 text-xs">
        <LogoMark className="size-5" /> Read-only report. Made with <Link href="/" className="underline underline-offset-2">Growth OS</Link>.
      </footer>
    </main>
  );
}
