import type { Metadata } from "next";
import { IntegrationsClient, type IntegrationRow, type SyncRun } from "@/components/app/integrations-client";
import { LockedModule, PageHeader } from "@/components/app/primitives";
import { minimumPlanFor, planHasFeature } from "@/lib/billing/plans";
import { INTEGRATIONS, integrationById } from "@/lib/integrations/catalog";
import { requireWorkspace } from "@/lib/workspace";

export const metadata: Metadata = { title: "Integrations" };

export default async function IntegrationsPage({ searchParams }: { searchParams: Promise<{ error?: string; connected?: string }> }) {
  const { db, workspace, plan, role } = await requireWorkspace();
  const header = <PageHeader title="Integrations" description="Bring in real numbers from the services you already use. What's connected and what's only planned is always clear." />;
  if (!planHasFeature(plan, "integrations")) {
    return <>{header}<LockedModule feature="Integrations" planName={minimumPlanFor("integrations").name} description="Import revenue, traffic and search data automatically, so your analytics stay current without manual entry." /></>;
  }
  const { error, connected } = await searchParams;
  const rows = await db.select<IntegrationRow & { id: string }>("integrations", { where: { workspace_id: workspace.id } });
  const runs = rows.length
    ? await db.select<{ id: string; integration_id: string; status: string; records: number; error: string; started_at: string }>("integration_sync_runs", { where: { workspace_id: workspace.id }, order: [{ column: "started_at", ascending: false }], limit: 40 })
    : [];
  const providerOf = new Map(rows.map((r) => [r.id, r.provider]));
  const syncRuns: SyncRun[] = runs.map((r) => ({ ...r, provider: providerOf.get(r.integration_id) ?? "" }));
  // Only says whether server settings exist. The values themselves never reach the page.
  const configured = Object.fromEntries(INTEGRATIONS.map((i) => [i.id, !i.env?.some((name) => !process.env[name])]));
  return (
    <>
      {header}
      <IntegrationsClient
        rows={rows}
        runs={syncRuns}
        configured={configured}
        canManage={["owner", "admin"].includes(role)}
        error={error ? error.slice(0, 300) : null}
        connected={connected ? integrationById(connected)?.name ?? null : null}
        showSetup={process.env.NODE_ENV !== "production"}
      />
    </>
  );
}
