import "server-only";
import { runWorkflow } from "@/lib/ai/run";
import { PLANS, type PlanId } from "@/lib/billing/plans";
import { refreshCompetitor } from "@/lib/competitors";
import { getAdminDb, type Db } from "@/lib/db";
import type { BusinessProfile, Metric, Task } from "@/lib/domain";
import { addDays, isoDate } from "@/lib/utils";
import { notify } from "@/lib/workspace";
import { ACTIONS, type RuleRow, type RunRow } from "./catalog";

/**
 * Deterministic rules, not autonomous agents. A rule matches one event and does one
 * listed action. Each run is recorded, retried with backoff, and deduplicated. Nothing
 * here can publish, send to customers, or change an external system.
 */

const MAX_ATTEMPTS = 3;
const BACKOFF_MINUTES = [5, 30, 120];

export type EventPayload = { entityId?: string; title?: string; href?: string; [key: string]: unknown };

function matches(rule: RuleRow, payload: EventPayload) {
  const { min_issues: minIssues, metric_id: metricId } = rule.conditions ?? {};
  if (minIssues && Number(payload.issues ?? 0) < minIssues) return false;
  if (metricId && payload.metricId !== metricId) return false;
  return true;
}

/** Fires every matching rule for an event in a workspace. */
export async function emitEvent(workspaceId: string, trigger: string, payload: EventPayload, dedupeKey?: string) {
  const admin = getAdminDb();
  const rules = await admin.select<RuleRow>("automation_rules", { where: { workspace_id: workspaceId, trigger_type: trigger, enabled: true } });
  for (const rule of rules) {
    if (matches(rule, payload)) await fireRule(admin, rule, payload, dedupeKey ?? `${payload.entityId ?? "event"}:${Date.now()}`);
  }
}

async function fireRule(admin: Db, rule: RuleRow, payload: EventPayload, dedupeKey: string) {
  const action = ACTIONS.find((a) => a.id === rule.action_type);
  const [run] = await admin.insertIfAbsent<RunRow>(
    "automation_runs",
    {
      workspace_id: rule.workspace_id,
      rule_id: rule.id,
      dedupe_key: dedupeKey,
      status: rule.requires_approval ? "awaiting_approval" : "running",
      summary: payload.title ? `${rule.name}: ${payload.title}` : rule.name,
      payload,
    },
    "rule_id,dedupe_key",
  );
  if (!run) return null; // Already handled.
  await admin.update("automation_rules", { id: rule.id }, { last_fired_at: new Date().toISOString() });
  if (rule.requires_approval) {
    await notify(rule.workspace_id, { title: "An automation needs your approval", body: `${rule.name}: ${action?.label ?? rule.action_type}`, href: "/app/automations", kind: "automation" });
    return run;
  }
  return executeRun(admin, rule, run);
}

async function ownerContext(admin: Db, workspaceId: string) {
  const [workspace, business, subscription] = await Promise.all([
    admin.one<{ owner_id: string }>("workspaces", { id: workspaceId }),
    admin.one<BusinessProfile>("business_profiles", { workspace_id: workspaceId }),
    admin.one<{ plan: PlanId; status: string }>("subscriptions", { workspace_id: workspaceId }),
  ]);
  if (!workspace || !business) throw new Error("This workspace isn't fully set up.");
  const active = subscription && ["active", "trialing", "past_due"].includes(subscription.status);
  return { db: admin, workspaceId, userId: workspace.owner_id, business, plan: (active ? subscription.plan : "free") as PlanId };
}

/** Carries out one rule's action, and returns a short description of what happened. */
async function performAction(admin: Db, rule: RuleRow, payload: EventPayload): Promise<string> {
  const config = rule.action_config ?? {};
  switch (rule.action_type) {
    case "notify":
      await notify(rule.workspace_id, { title: config.message || rule.name, body: payload.title, href: payload.href, kind: "automation" });
      return "Sent a notification";
    case "create_task": {
      const title = (config.title || rule.name).slice(0, 280);
      const description = [payload.title && `From: ${payload.title}`, `Created by the automation "${rule.name}".`].filter(Boolean).join("\n\n");
      await admin.insert("tasks", {
        workspace_id: rule.workspace_id,
        title,
        description,
        priority: ["urgent", "high", "medium", "low"].includes(config.priority ?? "") ? config.priority : "medium",
        due_date: isoDate(addDays(new Date(), 7)),
        related_module: "general",
      });
      return `Created the task "${title}"`;
    }
    case "analytics_summary": {
      const env = await ownerContext(admin, rule.workspace_id);
      await runWorkflow("analytics_summary", {}, env, undefined, { fromAutomation: true });
      return "Wrote a performance summary";
    }
    case "refresh_competitors": {
      const env = await ownerContext(admin, rule.workspace_id);
      if (!PLANS[env.plan].features.includes("competitors")) throw new Error("Competitor Intelligence isn't on this plan.");
      const competitors = await admin.select<{ id: string }>("competitor_profiles", { where: { workspace_id: rule.workspace_id }, columns: ["id"] });
      let changed = 0;
      for (const competitor of competitors) {
        const result = await refreshCompetitor(admin, rule.workspace_id, competitor.id);
        if (result.changes.length) changed += 1;
      }
      return `Re-read ${competitors.length} competitor site${competitors.length === 1 ? "" : "s"}, ${changed} changed`;
    }
    case "campaign_assets": {
      if (!payload.entityId) throw new Error("No campaign was attached to this event.");
      const env = await ownerContext(admin, rule.workspace_id);
      const campaign = await admin.one<{ objective: string; audience: string; brief: string }>("campaigns", { id: String(payload.entityId), workspace_id: rule.workspace_id });
      if (!campaign) throw new Error("That campaign no longer exists.");
      await runWorkflow(
        "marketing_generate",
        { assetType: "campaign_brief", objective: campaign.objective, audience: campaign.audience, details: campaign.brief, campaignId: payload.entityId },
        env,
        undefined,
        { fromAutomation: true },
      );
      return "Drafted a campaign brief for your review. Nothing was published.";
    }
    default:
      throw new Error(`Unknown action: ${rule.action_type}`);
  }
}

export async function executeRun(admin: Db, rule: RuleRow, run: RunRow) {
  const attempts = run.attempts + 1;
  await admin.update("automation_runs", { id: run.id }, { status: "running", attempts });
  try {
    const result = await performAction(admin, rule, run.payload as EventPayload);
    const [done] = await admin.update<RunRow>("automation_runs", { id: run.id }, { status: "succeeded", result, error: "", next_attempt_at: null, finished_at: new Date().toISOString() });
    return done;
  } catch (error) {
    const message = (error as Error).message?.slice(0, 500) || "The automation failed.";
    const retry = attempts < MAX_ATTEMPTS;
    const [failed] = await admin.update<RunRow>("automation_runs", { id: run.id }, {
      status: retry ? "retrying" : "failed",
      error: message,
      next_attempt_at: retry ? new Date(Date.now() + BACKOFF_MINUTES[attempts - 1] * 60_000).toISOString() : null,
      finished_at: retry ? null : new Date().toISOString(),
    });
    if (!retry) await notify(rule.workspace_id, { title: "An automation failed", body: `${rule.name}: ${message}`, href: "/app/automations", kind: "automation" });
    return failed;
  }
}

/** Runs an approved or manually retried run. The caller has checked permission. */
export async function runNow(admin: Db, workspaceId: string, runId: string) {
  const run = await admin.one<RunRow>("automation_runs", { id: runId, workspace_id: workspaceId });
  if (!run) throw new Error("That run wasn't found.");
  const rule = await admin.one<RuleRow>("automation_rules", { id: run.rule_id, workspace_id: workspaceId });
  if (!rule) throw new Error("That rule no longer exists.");
  return executeRun(admin, rule, run);
}

const SCHEDULE_DAYS = { daily: 1, weekly: 7, monthly: 30 };

/** Time-based checks. Called by the cron route for everything, or for one workspace from "Run checks now". */
export async function tick(workspaceId?: string, now = new Date()) {
  const admin = getAdminDb();
  const scope: Record<string, string> = workspaceId ? { workspace_id: workspaceId } : {};
  const summary = { retried: 0, overdue: 0, kpi: 0, scheduled: 0 };

  const retries = await admin.select<RunRow>("automation_runs", { where: { ...scope, status: "retrying", next_attempt_at: { lte: now.toISOString() } }, limit: 50 });
  for (const run of retries) {
    await runNow(admin, run.workspace_id, run.id);
    summary.retried += 1;
  }

  const rules = await admin.select<RuleRow>("automation_rules", { where: { ...scope, enabled: true } });

  for (const rule of rules.filter((r) => r.trigger_type === "task_overdue")) {
    const tasks = await admin.select<Task>("tasks", { where: { workspace_id: rule.workspace_id, due_date: { lte: isoDate(addDays(now, -1)) }, status: { neq: "done" } }, columns: ["id", "title"], limit: 50 });
    for (const task of tasks) {
      if (await fireRule(admin, rule, { entityId: task.id, title: task.title, href: "/app/tasks" }, `overdue:${task.id}`)) summary.overdue += 1;
    }
  }

  for (const rule of rules.filter((r) => r.trigger_type === "kpi_threshold")) {
    const metrics = await admin.select<Metric>("metrics", { where: { workspace_id: rule.workspace_id } });
    for (const metric of metrics) {
      if (metric.alert_below == null && metric.alert_above == null) continue;
      if (rule.conditions?.metric_id && rule.conditions.metric_id !== metric.id) continue;
      const [latest] = await admin.select<{ id: string; value: number; period_date: string }>("metric_snapshots", { where: { metric_id: metric.id }, order: [{ column: "period_date", ascending: false }], limit: 1 });
      if (!latest) continue;
      const breached = (metric.alert_below != null && latest.value < metric.alert_below) || (metric.alert_above != null && latest.value > metric.alert_above);
      if (breached) {
        const fired = await fireRule(admin, rule, { entityId: metric.id, metricId: metric.id, title: `${metric.label} is at ${latest.value}`, href: "/app/analytics" }, `kpi:${metric.id}:${latest.period_date}`);
        if (fired) summary.kpi += 1;
      }
    }
  }

  for (const rule of rules.filter((r) => r.trigger_type === "schedule" && r.schedule)) {
    const days = SCHEDULE_DAYS[rule.schedule!];
    const due = !rule.last_fired_at || now.getTime() - new Date(rule.last_fired_at).getTime() >= (days - 0.04) * 86400_000;
    if (due && (await fireRule(admin, rule, { title: rule.name }, `schedule:${isoDate(now)}`))) summary.scheduled += 1;
  }

  return summary;
}
