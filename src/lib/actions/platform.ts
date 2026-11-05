"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { runNow, tick } from "@/lib/automation/engine";
import { ACTIONS, TRIGGERS, type TriggerId } from "@/lib/automation/catalog";
import { planHasFeature, minimumPlanFor } from "@/lib/billing/plans";
import { refreshCompetitor } from "@/lib/competitors";
import { getAdminDb } from "@/lib/db";
import type { Experiment, GeneratedAsset, RecommendationRow } from "@/lib/domain";
import { integrationById } from "@/lib/integrations/catalog";
import { ConnectorError, fetchStripe } from "@/lib/integrations/connectors";
import { storeCredentials, syncIntegration, writePoints } from "@/lib/integrations/sync";
import { parseMetricCsv } from "@/lib/csv";
import { recordKnowledge } from "@/lib/knowledge";
import { FetchFailedError, UnsafeUrlError } from "@/lib/web/safe-fetch";
import { ActionError, logActivity, workspaceForAction } from "@/lib/workspace";
import { parsePatch } from "@/lib/validation";
import { type ActionResult, safely } from "./result";

const Id = z.string().uuid();
const DateStr = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

// Experiments --------------------------------------------------------------------

const ExperimentFields = z.object({
  title: z.string().trim().min(2, "Name the experiment.").max(300),
  problem: z.string().trim().max(2000).default(""),
  hypothesis: z.string().trim().max(2000).default(""),
  proposed_change: z.string().trim().max(2000).default(""),
  expected_impact: z.string().trim().max(1000).default(""),
  confidence: z.enum(["low", "medium", "high"]).default("medium"),
  measurement: z.string().trim().max(1000).default(""),
  metric_id: Id.nullable().default(null),
  status: z.enum(["idea", "planned", "running", "completed", "abandoned"]).default("idea"),
  start_date: DateStr.nullable().default(null),
  end_date: DateStr.nullable().default(null),
  baseline_value: z.number().finite().nullable().default(null),
  result_value: z.number().finite().nullable().default(null),
  sample_notes: z.string().trim().max(1000).default(""),
  outcome: z.enum(["improved", "worse", "inconclusive"]).nullable().default(null),
  result_summary: z.string().trim().max(2000).default(""),
  source_module: z.string().trim().max(40).default("general"),
});

/** An experiment can't be called a win or loss without a measured result. */
function assertHonestOutcome(fields: { outcome?: string | null; result_value?: number | null; baseline_value?: number | null }) {
  if ((fields.outcome === "improved" || fields.outcome === "worse") && (fields.result_value == null || fields.baseline_value == null)) {
    throw new ActionError("Enter the before and after numbers to record a result. Without them, mark it inconclusive.");
  }
}

export async function createExperiment(raw: unknown): Promise<ActionResult<Experiment>> {
  return safely(async () => {
    const ctx = await workspaceForAction();
    const input = ExperimentFields.parse(raw);
    assertHonestOutcome(input);
    const [row] = await ctx.db.insert<Experiment>("experiments", { ...input, workspace_id: ctx.workspace.id, created_by: ctx.user.id });
    await logActivity(ctx, { action: "created", summary: `added the experiment "${input.title}"`, entityType: "experiment", entityId: row.id, href: "/app/experiments" });
    revalidatePath("/app/experiments");
    return row;
  });
}

export async function updateExperiment(id: string, raw: unknown): Promise<ActionResult<Experiment>> {
  return safely(async () => {
    const ctx = await workspaceForAction();
    const experimentId = Id.parse(id);
    const patch = parsePatch(ExperimentFields, raw);
    const current = await ctx.db.one<Experiment>("experiments", { id: experimentId, workspace_id: ctx.workspace.id });
    if (!current) throw new ActionError("That experiment wasn't found.");
    assertHonestOutcome({ ...current, ...patch });
    const [row] = await ctx.db.update<Experiment>("experiments", { id: experimentId, workspace_id: ctx.workspace.id }, patch);
    if (patch.outcome && patch.outcome !== current.outcome) {
      await recordKnowledge(ctx.db, ctx.workspace.id, [{
        category: "funnel",
        statement: `Experiment "${row.title}": ${patch.outcome}. Before ${row.baseline_value ?? "unknown"}, after ${row.result_value ?? "unknown"}. ${row.result_summary}`.trim(),
        evidence: patch.outcome === "inconclusive" ? "hypothesis" : "verified",
        sourceType: "metric",
        sourceLabel: "Experiment results",
        dedupeKey: `experiment:${row.id}`,
      }], ctx.user.id);
      await logActivity(ctx, { action: "completed", summary: `recorded a result for "${row.title}": ${patch.outcome}`, entityType: "experiment", entityId: row.id, href: "/app/experiments" });
    }
    revalidatePath("/app/experiments");
    revalidatePath("/app");
    return row;
  });
}

export async function deleteExperiment(id: string): Promise<ActionResult> {
  return safely(async () => {
    const ctx = await workspaceForAction();
    await ctx.db.remove("experiments", { id: Id.parse(id), workspace_id: ctx.workspace.id });
    revalidatePath("/app/experiments");
    return undefined;
  });
}

// Turning recommendations into other work ----------------------------------------

export async function convertRecommendationTo(id: string, target: "project" | "experiment" | "campaign" | "goal"): Promise<ActionResult<{ href: string }>> {
  return safely(async () => {
    const ctx = await workspaceForAction();
    const recId = Id.parse(id);
    const rec = await ctx.db.one<RecommendationRow>("recommendations", { id: recId, workspace_id: ctx.workspace.id });
    if (!rec) throw new ActionError("That recommendation wasn't found.");
    let href = "/app/tasks";
    switch (z.enum(["project", "experiment", "campaign", "goal"]).parse(target)) {
      case "project": {
        const [project] = await ctx.db.insert<{ id: string }>("projects", { workspace_id: ctx.workspace.id, name: rec.title.slice(0, 160), description: rec.what });
        await ctx.db.insert("tasks", rec.steps.slice(0, 20).map((step) => ({
          workspace_id: ctx.workspace.id,
          project_id: project.id,
          recommendation_id: rec.id,
          title: step.slice(0, 300),
          description: `Part of: ${rec.title}`,
          priority: rec.priority,
          related_module: rec.related_module,
          created_by: ctx.user.id,
        })));
        href = `/app/tasks?project=${project.id}`;
        break;
      }
      case "experiment": {
        await ctx.db.insert("experiments", {
          workspace_id: ctx.workspace.id,
          title: rec.title.slice(0, 300),
          problem: rec.why,
          hypothesis: rec.what,
          proposed_change: rec.steps.join("\n"),
          expected_impact: rec.expected_benefit,
          confidence: "medium",
          measurement: rec.success_measure,
          source_module: rec.source_module,
          recommendation_id: rec.id,
          created_by: ctx.user.id,
        });
        href = "/app/experiments";
        break;
      }
      case "campaign": {
        const [campaign] = await ctx.db.insert<{ id: string }>("campaigns", { workspace_id: ctx.workspace.id, name: rec.title.slice(0, 160), objective: rec.what, brief: `${rec.why}\n\nMeasure: ${rec.success_measure}`, kpis: rec.success_measure });
        href = `/app/campaigns?campaign=${campaign.id}`;
        break;
      }
      case "goal": {
        await ctx.db.insert("business_goals", { workspace_id: ctx.workspace.id, title: rec.title.slice(0, 200), description: rec.success_measure });
        href = "/app/analytics";
        break;
      }
    }
    await ctx.db.update("recommendations", { id: rec.id, workspace_id: ctx.workspace.id }, { status: "converted" });
    await logActivity(ctx, { action: "converted", summary: `turned "${rec.title}" into a ${target}`, entityType: "recommendation", entityId: rec.id, href });
    revalidatePath("/app", "layout");
    return { href };
  });
}

// Brand --------------------------------------------------------------------------

const list = z.array(z.string().trim().max(200)).max(30).default([]);

export async function saveBrandProfile(raw: unknown): Promise<ActionResult> {
  return safely(async () => {
    const ctx = await workspaceForAction();
    const input = z.object({ voice: z.string().trim().max(2000).default(""), tone_do: list, tone_dont: list, words_to_use: list, words_to_avoid: list, guidelines: z.string().trim().max(6000).default("") }).parse(raw);
    await ctx.db.upsert("brand_profiles", { ...input, workspace_id: ctx.workspace.id, updated_at: new Date().toISOString() }, "workspace_id");
    if (input.voice) {
      await recordKnowledge(ctx.db, ctx.workspace.id, [{ category: "brand", statement: `Brand voice: ${input.voice}`, evidence: "reported", sourceType: "manual", sourceLabel: "Brand settings", dedupeKey: "brand:voice" }], ctx.user.id);
    }
    await logActivity(ctx, { action: "updated", summary: "updated the brand voice", href: "/app/brand" });
    revalidatePath("/app/brand");
    return undefined;
  });
}

const PersonaFields = z.object({
  name: z.string().trim().min(1, "Give the persona a name.").max(120),
  description: z.string().trim().max(1500).default(""),
  goals: z.string().trim().max(1500).default(""),
  frustrations: z.string().trim().max(1500).default(""),
  where_they_are: z.string().trim().max(800).default(""),
  evidence: z.enum(["verified", "reported", "estimate", "hypothesis"]).default("hypothesis"),
});

export async function savePersona(id: string | null, raw: unknown): Promise<ActionResult> {
  return safely(async () => {
    const ctx = await workspaceForAction();
    const input = PersonaFields.parse(raw);
    if (id) await ctx.db.update("personas", { id: Id.parse(id), workspace_id: ctx.workspace.id }, input);
    else await ctx.db.insert("personas", { ...input, workspace_id: ctx.workspace.id });
    revalidatePath("/app/brand");
    return undefined;
  });
}

export async function deletePersona(id: string): Promise<ActionResult> {
  return safely(async () => {
    const ctx = await workspaceForAction();
    await ctx.db.remove("personas", { id: Id.parse(id), workspace_id: ctx.workspace.id });
    revalidatePath("/app/brand");
    return undefined;
  });
}

// Assets: approval, versions and feedback ---------------------------------------

export async function setAssetApproval(id: string, approval: string): Promise<ActionResult> {
  return safely(async () => {
    const ctx = await workspaceForAction();
    const value = z.enum(["draft", "in_review", "approved"]).parse(approval);
    if (value === "approved" && ctx.role === "member") throw new ActionError("Only owners, admins and managers can approve content.");
    const [asset] = await ctx.db.update<{ title: string }>("generated_assets", { id: Id.parse(id), workspace_id: ctx.workspace.id }, { approval: value });
    if (asset) await logActivity(ctx, { action: value, summary: `marked "${asset.title}" as ${value.replace("_", " ")}`, entityType: "asset", entityId: id });
    revalidatePath("/app/marketing");
    revalidatePath("/app/campaigns");
    return undefined;
  });
}

export async function listAssetVersions(id: string) {
  return safely(async () => {
    const ctx = await workspaceForAction("read");
    return ctx.db.select<{ id: string; version: number; title: string; content: Record<string, unknown>; note: string; created_at: string }>("asset_versions", {
      where: { asset_id: Id.parse(id), workspace_id: ctx.workspace.id },
      order: [{ column: "version", ascending: false }],
      limit: 50,
    });
  });
}

/** Restores an earlier version, keeping the current one in history so nothing is lost. */
export async function restoreAssetVersion(assetId: string, versionId: string): Promise<ActionResult> {
  return safely(async () => {
    const ctx = await workspaceForAction();
    const asset = await ctx.db.one<GeneratedAsset>("generated_assets", { id: Id.parse(assetId), workspace_id: ctx.workspace.id });
    const version = await ctx.db.one<{ title: string; content: Record<string, unknown>; version: number }>("asset_versions", { id: Id.parse(versionId), asset_id: assetId, workspace_id: ctx.workspace.id });
    if (!asset || !version) throw new ActionError("That version wasn't found.");
    await ctx.db.insert("asset_versions", { asset_id: asset.id, workspace_id: ctx.workspace.id, version: asset.version, title: asset.title, content: asset.content, note: "Before restoring an earlier version", created_by: ctx.user.id });
    await ctx.db.update("generated_assets", { id: asset.id, workspace_id: ctx.workspace.id }, { title: version.title, content: version.content, version: asset.version + 1 });
    revalidatePath("/app/marketing");
    return undefined;
  });
}

export async function rateGeneration(generationId: string, rating: "up" | "down", note = ""): Promise<ActionResult> {
  return safely(async () => {
    const ctx = await workspaceForAction("read");
    const id = Id.parse(generationId);
    if (!(await ctx.db.one("ai_generations", { id, workspace_id: ctx.workspace.id }))) throw new ActionError("That result wasn't found.");
    await ctx.db.upsert("ai_feedback", { generation_id: id, workspace_id: ctx.workspace.id, user_id: ctx.user.id, rating: z.enum(["up", "down"]).parse(rating), note: z.string().max(1000).parse(note) }, "generation_id,user_id");
    return undefined;
  });
}

export async function saveTemplate(module: string, name: string, inputs: unknown): Promise<ActionResult> {
  return safely(async () => {
    const ctx = await workspaceForAction();
    await ctx.db.insert("prompt_templates", {
      workspace_id: ctx.workspace.id,
      module: z.string().max(40).parse(module),
      name: z.string().trim().min(1, "Name the template.").max(120).parse(name),
      inputs: z.record(z.string(), z.unknown()).parse(inputs),
      created_by: ctx.user.id,
    });
    revalidatePath(`/app/${module}`);
    return undefined;
  });
}

export async function deleteTemplate(id: string): Promise<ActionResult> {
  return safely(async () => {
    const ctx = await workspaceForAction();
    await ctx.db.remove("prompt_templates", { id: Id.parse(id), workspace_id: ctx.workspace.id });
    revalidatePath("/app", "layout");
    return undefined;
  });
}

// Metrics ------------------------------------------------------------------------

export async function addCustomMetric(raw: unknown): Promise<ActionResult> {
  return safely(async () => {
    const ctx = await workspaceForAction();
    const input = z.object({
      label: z.string().trim().min(1, "Name the metric.").max(80),
      unit: z.enum(["number", "currency", "percent"]).default("number"),
      higher_is_better: z.boolean().default(true),
      description: z.string().trim().max(300).default(""),
    }).parse(raw);
    const key = `custom_${input.label.toLowerCase().replace(/[^a-z0-9]+/g, "_").slice(0, 50)}`;
    await ctx.db.upsert("metrics", { ...input, key, workspace_id: ctx.workspace.id, is_custom: true, source: "manual" }, "workspace_id,key");
    revalidatePath("/app/analytics");
    return undefined;
  });
}

export async function setMetricAlerts(id: string, below: number | null, above: number | null): Promise<ActionResult> {
  return safely(async () => {
    const ctx = await workspaceForAction();
    await ctx.db.update("metrics", { id: Id.parse(id), workspace_id: ctx.workspace.id }, { alert_below: z.number().finite().nullable().parse(below), alert_above: z.number().finite().nullable().parse(above) });
    revalidatePath("/app/analytics");
    return undefined;
  });
}

/** Imports rows of date, metric, value. Bad rows are reported rather than guessed at. */
export async function importMetricCsv(text: string): Promise<ActionResult<{ imported: number; skipped: string[] }>> {
  return safely(async () => {
    const ctx = await workspaceForAction();
    if (text.length > 2_000_000) throw new ActionError("That file is too large. Keep it under 2 MB.");
    const { points, errors } = parseMetricCsv(text);
    if (!points.length) throw new ActionError(errors[0] ?? "No rows could be read. Use the columns date, metric, value.");
    const imported = await writePoints(ctx.workspace.id, "csv", points);
    await logActivity(ctx, { action: "imported", summary: `imported ${imported} metric values from a CSV`, href: "/app/analytics" });
    const { emitEvent } = await import("@/lib/automation/engine");
    await emitEvent(ctx.workspace.id, "metric_recorded", { title: `${imported} values imported from a CSV`, href: "/app/analytics" }).catch(() => {});
    revalidatePath("/app/analytics");
    revalidatePath("/app");
    return { imported, skipped: errors.slice(0, 10) };
  });
}

// Automations --------------------------------------------------------------------

const triggerIds = TRIGGERS.map((t) => t.id) as [string, ...string[]];
const actionIds = ACTIONS.map((a) => a.id) as [string, ...string[]];

const RuleFields = z.object({
  name: z.string().trim().min(1, "Name the rule.").max(160),
  trigger_type: z.enum(triggerIds),
  conditions: z.object({ min_issues: z.number().int().min(1).max(100).optional(), metric_id: Id.optional() }).default({}),
  action_type: z.enum(actionIds),
  action_config: z.object({ title: z.string().trim().max(280).optional(), message: z.string().trim().max(280).optional(), priority: z.enum(["urgent", "high", "medium", "low"]).optional() }).default({}),
  requires_approval: z.boolean().default(false),
  schedule: z.enum(["daily", "weekly", "monthly"]).nullable().default(null),
  enabled: z.boolean().default(true),
});

async function automationContext() {
  const ctx = await workspaceForAction("manage");
  if (!planHasFeature(ctx.plan, "automations")) throw new ActionError(`Automations are available on the ${minimumPlanFor("automations").name} plan and above.`);
  return ctx;
}

export async function saveRule(id: string | null, raw: unknown): Promise<ActionResult> {
  return safely(async () => {
    const ctx = await automationContext();
    const input = RuleFields.parse(raw);
    if ((input.trigger_type as TriggerId) === "schedule" && !input.schedule) throw new ActionError("Choose how often this should run.");
    // Anything that spends credits waits for approval unless someone deliberately turns that off.
    if (id) await ctx.db.update("automation_rules", { id: Id.parse(id), workspace_id: ctx.workspace.id }, input);
    else await ctx.db.insert("automation_rules", { ...input, workspace_id: ctx.workspace.id, created_by: ctx.user.id });
    await logActivity(ctx, { action: id ? "updated" : "created", summary: `${id ? "updated" : "created"} the automation "${input.name}"`, href: "/app/automations" });
    revalidatePath("/app/automations");
    return undefined;
  });
}

export async function deleteRule(id: string): Promise<ActionResult> {
  return safely(async () => {
    const ctx = await workspaceForAction("manage");
    await ctx.db.remove("automation_rules", { id: Id.parse(id), workspace_id: ctx.workspace.id });
    revalidatePath("/app/automations");
    return undefined;
  });
}

export async function decideRun(id: string, decision: "approve" | "reject" | "retry"): Promise<ActionResult> {
  return safely(async () => {
    const ctx = await automationContext();
    const runId = Id.parse(id);
    const admin = getAdminDb();
    const run = await admin.one<{ status: string; summary: string }>("automation_runs", { id: runId, workspace_id: ctx.workspace.id });
    if (!run) throw new ActionError("That run wasn't found.");
    if (decision === "reject") {
      await admin.update("automation_runs", { id: runId }, { status: "rejected", decided_by: ctx.user.id, finished_at: new Date().toISOString() });
    } else {
      const allowed = decision === "approve" ? run.status === "awaiting_approval" : ["failed", "retrying"].includes(run.status);
      if (!allowed) throw new ActionError("This run can't do that any more.");
      await admin.update("automation_runs", { id: runId }, { decided_by: ctx.user.id, ...(decision === "retry" ? { attempts: 0 } : {}) });
      await runNow(admin, ctx.workspace.id, runId);
    }
    await logActivity(ctx, { action: decision, summary: `${decision === "approve" ? "approved" : decision === "reject" ? "rejected" : "retried"} the automation "${run.summary}"`, href: "/app/automations" });
    revalidatePath("/app/automations");
    return undefined;
  });
}

export async function runChecksNow(): Promise<ActionResult<Awaited<ReturnType<typeof tick>>>> {
  return safely(async () => {
    const ctx = await automationContext();
    const summary = await tick(ctx.workspace.id);
    revalidatePath("/app/automations");
    return summary;
  });
}

// Integrations -------------------------------------------------------------------

async function integrationContext() {
  const ctx = await workspaceForAction("admin");
  if (!planHasFeature(ctx.plan, "integrations")) throw new ActionError(`Integrations are available on the ${minimumPlanFor("integrations").name} plan and above.`);
  return ctx;
}

/** Stripe connects with a restricted key: it's verified with a real read before anything is saved. */
export async function connectStripe(apiKey: string): Promise<ActionResult<{ records: number }>> {
  return safely(async () => {
    const ctx = await integrationContext();
    const key = z.string().trim().min(10, "Paste your restricted key.").max(300).parse(apiKey);
    if (key.startsWith("sk_")) throw new ActionError("Please use a restricted key (it starts with rk_), not your secret key. Growth OS only needs read access.");
    try {
      await fetchStripe({ api_key: key });
    } catch (error) {
      throw new ActionError(error instanceof ConnectorError ? error.message : "Stripe didn't accept that key.");
    }
    const [integration] = await getAdminDb().upsert<{ id: string; workspace_id: string; provider: string; status: string; last_sync_at: string | null }>("integrations", {
      workspace_id: ctx.workspace.id,
      provider: "stripe",
      status: "connected",
      account_label: `Key ending ${key.slice(-4)}`,
      connected_by: ctx.user.id,
      last_error: "",
    }, "workspace_id,provider");
    await storeCredentials(integration.id, { api_key: key });
    const result = await syncIntegration(integration);
    await logActivity(ctx, { action: "connected", summary: "connected Stripe", href: "/app/integrations" });
    revalidatePath("/app/integrations");
    revalidatePath("/app/analytics");
    return result;
  });
}

export async function syncNow(provider: string): Promise<ActionResult<{ records: number }>> {
  return safely(async () => {
    const ctx = await workspaceForAction("manage");
    const row = await getAdminDb().one<{ id: string; workspace_id: string; provider: string; status: string; last_sync_at: string | null }>("integrations", { workspace_id: ctx.workspace.id, provider: z.string().max(40).parse(provider) });
    if (!row || !["connected", "error"].includes(row.status)) throw new ActionError("That integration isn't connected.");
    try {
      const result = await syncIntegration(row);
      revalidatePath("/app/integrations");
      revalidatePath("/app/analytics");
      return result;
    } catch (error) {
      revalidatePath("/app/integrations");
      throw new ActionError((error as Error).message);
    }
  });
}

export async function disconnectIntegration(provider: string): Promise<ActionResult> {
  return safely(async () => {
    const ctx = await workspaceForAction("admin");
    const definition = integrationById(provider);
    const admin = getAdminDb();
    const row = await admin.one<{ id: string }>("integrations", { workspace_id: ctx.workspace.id, provider: z.string().max(40).parse(provider) });
    if (row) {
      // Stored credentials are deleted. Metrics already imported stay, marked with their source.
      await admin.remove("integration_secrets", { integration_id: row.id });
      await admin.update("integrations", { id: row.id }, { status: "disconnected", account_label: "", last_error: "" });
    }
    await logActivity(ctx, { action: "disconnected", summary: `disconnected ${definition?.name ?? provider}`, href: "/app/integrations" });
    revalidatePath("/app/integrations");
    return undefined;
  });
}

// Competitors --------------------------------------------------------------------

export async function refreshCompetitorNow(id: string): Promise<ActionResult<{ changes: number; first: boolean }>> {
  return safely(async () => {
    const ctx = await workspaceForAction();
    if (!planHasFeature(ctx.plan, "competitors")) throw new ActionError("Competitor Intelligence is available on the Pro plan and above.");
    try {
      const result = await refreshCompetitor(ctx.db, ctx.workspace.id, Id.parse(id));
      revalidatePath("/app/competitors");
      return { changes: result.changes.length, first: result.first };
    } catch (error) {
      if (error instanceof UnsafeUrlError || error instanceof FetchFailedError) throw new ActionError(error.message);
      throw error;
    }
  });
}
