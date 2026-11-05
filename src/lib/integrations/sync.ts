import "server-only";
import { getAdminDb } from "@/lib/db";
import { recordKnowledge } from "@/lib/knowledge";
import { notify } from "@/lib/workspace";
import { CONNECTORS, ConnectorError, isTokenExpired, refreshGoogleToken, type MetricPoint } from "./connectors";
import { decryptCredentials, encryptCredentials, type Credentials } from "./crypto";

type IntegrationRow = { id: string; workspace_id: string; provider: string; status: string; last_sync_at: string | null };

export async function storeCredentials(integrationId: string, credentials: Credentials) {
  await getAdminDb().upsert("integration_secrets", { integration_id: integrationId, ciphertext: encryptCredentials(credentials), updated_at: new Date().toISOString() }, "integration_id");
}

/** Writes measured values, each marked with where it came from. Connected data never overwrites other metrics. */
export async function writePoints(workspaceId: string, source: string, points: MetricPoint[]) {
  const admin = getAdminDb();
  const metricIds = new Map<string, string>();
  for (const point of points) {
    if (!metricIds.has(point.key)) {
      const [metric] = await admin.upsert<{ id: string }>("metrics", {
        workspace_id: workspaceId,
        key: point.key,
        label: point.label,
        unit: point.unit,
        higher_is_better: point.higherIsBetter,
        source,
      }, "workspace_id,key");
      metricIds.set(point.key, metric.id);
    }
    await admin.upsert("metric_snapshots", {
      workspace_id: workspaceId,
      metric_id: metricIds.get(point.key),
      period_date: point.date,
      value: point.value,
      source,
      is_demo: false,
    }, "metric_id,period_date");
  }
  const latest = new Map<string, MetricPoint>();
  for (const point of points) {
    const current = latest.get(point.key);
    if (!current || point.date > current.date) latest.set(point.key, point);
  }
  await recordKnowledge(admin, workspaceId, [...latest.values()].map((point) => ({
    category: "performance" as const,
    statement: `${point.label} was ${point.value}${point.unit === "percent" ? "%" : ""} on ${point.date}.`,
    // A connected service reports the number directly. A CSV is what someone uploaded, unchecked.
    evidence: source === "csv" ? ("reported" as const) : ("verified" as const),
    confidence: "high" as const,
    sourceType: source === "csv" ? ("csv" as const) : ("integration" as const),
    sourceLabel: source === "csv" ? "CSV import" : source.replace("_", " "),
    dedupeKey: `metric:${point.key}`,
  })));
  return points.length;
}

export async function syncIntegration(integration: IntegrationRow) {
  const admin = getAdminDb();
  const connector = CONNECTORS[integration.provider];
  if (!connector) throw new ConnectorError("This integration isn't available yet.");
  const [run] = await admin.insert<{ id: string }>("integration_sync_runs", { workspace_id: integration.workspace_id, integration_id: integration.id, status: "running" });
  try {
    const secret = await admin.one<{ ciphertext: string }>("integration_secrets", { integration_id: integration.id });
    if (!secret) throw new ConnectorError("This connection has no saved credentials. Please reconnect it.", true);
    let credentials = decryptCredentials(secret.ciphertext);
    if (["google_analytics", "search_console"].includes(integration.provider) && isTokenExpired(credentials)) {
      credentials = await refreshGoogleToken(credentials);
      await storeCredentials(integration.id, credentials);
    }
    const points = await connector(credentials);
    const records = await writePoints(integration.workspace_id, integration.provider, points);
    const finished = new Date().toISOString();
    await admin.update("integration_sync_runs", { id: run.id }, { status: "succeeded", records, finished_at: finished });
    await admin.update("integrations", { id: integration.id }, { status: "connected", last_sync_at: finished, last_error: "" });
    if (records) {
      const { emitEvent } = await import("@/lib/automation/engine");
      await emitEvent(integration.workspace_id, "metric_recorded", { title: `${records} new values from ${integration.provider}`, href: "/app/analytics" }, `sync:${run.id}`).catch(() => {});
    }
    return { records };
  } catch (error) {
    const message = error instanceof ConnectorError ? error.message : "The sync failed. We'll try again later.";
    if (!(error instanceof ConnectorError)) console.error("Integration sync failed:", (error as Error).message);
    await admin.update("integration_sync_runs", { id: run.id }, { status: "failed", error: message, finished_at: new Date().toISOString() });
    await admin.update("integrations", { id: integration.id }, { status: "error", last_error: message });
    if (error instanceof ConnectorError && error.needsReconnect) {
      await notify(integration.workspace_id, { title: `Reconnect ${integration.provider.replace("_", " ")}`, body: message, href: "/app/integrations", kind: "integration" });
    }
    throw new ConnectorError(message);
  }
}

/** Daily sync of everything connected. One failing connection never stops the others. */
export async function syncDueIntegrations(now = Date.now()) {
  const admin = getAdminDb();
  const rows = await admin.select<IntegrationRow>("integrations", { where: { status: ["connected", "error"] }, limit: 200 });
  let synced = 0;
  for (const row of rows) {
    if (row.last_sync_at && now - new Date(row.last_sync_at).getTime() < 20 * 3600_000) continue;
    try {
      await syncIntegration(row);
      synced += 1;
    } catch {
      // Recorded on the sync run; the integrations page shows it.
    }
  }
  return synced;
}
