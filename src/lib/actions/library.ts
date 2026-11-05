"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { PLANS } from "@/lib/billing/plans";
import { ALL_METRICS, type Metric } from "@/lib/domain";
import { addDays, isoDate } from "@/lib/utils";
import { validatePublicUrl } from "@/lib/web/safe-fetch";
import { ActionError, logActivity, workspaceForAction } from "@/lib/workspace";
import { parsePatch } from "@/lib/validation";
import { type ActionResult, safely } from "./result";

const Id = z.string().uuid();
const DateStr = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use a valid date.");

// Generated assets & campaigns -------------------------------------------------

const AssetContent = z.object({
  title: z.string().trim().min(1).max(200),
  pieces: z.array(z.object({ label: z.string().max(300), content: z.string().max(30000), notes: z.string().max(2000) })).max(60),
});

export async function saveMarketingEdits(id: string, raw: unknown): Promise<ActionResult> {
  return safely(async () => {
    const ctx = await workspaceForAction();
    const input = AssetContent.parse(raw);
    const asset = await ctx.db.one<{ content: Record<string, unknown>; version: number; title: string }>("generated_assets", { id: Id.parse(id), workspace_id: ctx.workspace.id });
    if (!asset) throw new ActionError("That asset wasn't found.");
    // The previous text is kept, so any edit can be undone.
    await ctx.db.insert("asset_versions", { asset_id: id, workspace_id: ctx.workspace.id, version: asset.version, title: asset.title, content: asset.content, note: "Before your edit", created_by: ctx.user.id });
    await ctx.db.update("generated_assets", { id, workspace_id: ctx.workspace.id }, {
      title: input.title,
      content: { ...asset.content, title: input.title, pieces: input.pieces },
      version: asset.version + 1,
    });
    revalidatePath("/app/marketing");
    return undefined;
  });
}

export async function deleteAsset(id: string): Promise<ActionResult> {
  return safely(async () => {
    const ctx = await workspaceForAction();
    await ctx.db.remove("generated_assets", { id: Id.parse(id), workspace_id: ctx.workspace.id });
    revalidatePath("/app", "layout");
    return undefined;
  });
}

export async function assignAssetCampaign(id: string, campaignId: string | null): Promise<ActionResult> {
  return safely(async () => {
    const ctx = await workspaceForAction();
    if (campaignId && !(await ctx.db.one("campaigns", { id: Id.parse(campaignId), workspace_id: ctx.workspace.id }))) {
      throw new ActionError("That campaign wasn't found.");
    }
    await ctx.db.update("generated_assets", { id: Id.parse(id), workspace_id: ctx.workspace.id }, { campaign_id: campaignId });
    revalidatePath("/app/marketing");
    return undefined;
  });
}

const CampaignFields = z.object({
  name: z.string().trim().min(1, "Give the campaign a name.").max(160),
  objective: z.string().trim().max(1000).default(""),
  audience: z.string().trim().max(1000).default(""),
  brief: z.string().trim().max(6000).default(""),
  status: z.enum(["draft", "active", "completed", "archived"]).default("draft"),
  channels: z.array(z.string().trim().max(40)).max(12).default([]),
  budget: z.string().trim().max(120).default(""),
  kpis: z.string().trim().max(1000).default(""),
  start_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().default(null),
  end_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().default(null),
  persona_id: Id.nullable().default(null),
  metric_id: Id.nullable().default(null),
  results_summary: z.string().trim().max(3000).default(""),
});

export async function createCampaign(raw: unknown): Promise<ActionResult<{ id: string; name: string }>> {
  return safely(async () => {
    const ctx = await workspaceForAction();
    const [row] = await ctx.db.insert<{ id: string; name: string }>("campaigns", { ...CampaignFields.parse(raw), workspace_id: ctx.workspace.id });
    await logActivity(ctx, { action: "created", summary: `created the campaign "${row.name}"`, entityType: "campaign", entityId: row.id, href: `/app/campaigns?campaign=${row.id}` });
    const { emitEvent } = await import("@/lib/automation/engine");
    await emitEvent(ctx.workspace.id, "campaign_created", { entityId: row.id, title: row.name, href: `/app/campaigns?campaign=${row.id}` }, `campaign:${row.id}`).catch((e) => console.error("Automation event failed:", e.message));
    revalidatePath("/app/marketing");
    revalidatePath("/app/campaigns");
    return row;
  });
}

export async function updateCampaign(id: string, raw: unknown): Promise<ActionResult> {
  return safely(async () => {
    const ctx = await workspaceForAction();
    await ctx.db.update("campaigns", { id: Id.parse(id), workspace_id: ctx.workspace.id }, parsePatch(CampaignFields, raw));
    revalidatePath("/app/marketing");
    return undefined;
  });
}

export async function deleteCampaign(id: string): Promise<ActionResult> {
  return safely(async () => {
    const ctx = await workspaceForAction();
    await ctx.db.remove("campaigns", { id: Id.parse(id), workspace_id: ctx.workspace.id });
    revalidatePath("/app/marketing");
    return undefined;
  });
}

// Audits ---------------------------------------------------------------------

export async function deleteAudit(id: string): Promise<ActionResult> {
  return safely(async () => {
    const ctx = await workspaceForAction();
    await ctx.db.remove("audits", { id: Id.parse(id), workspace_id: ctx.workspace.id });
    revalidatePath("/app/intelligence");
    return undefined;
  });
}

// Competitors ------------------------------------------------------------------

export async function addCompetitor(raw: unknown): Promise<ActionResult<{ id: string }>> {
  return safely(async () => {
    const ctx = await workspaceForAction();
    const input = z.object({
      name: z.string().trim().min(1, "Enter the competitor's name.").max(120),
      website_url: z.string().trim().min(3, "Enter their website.").max(500),
      notes: z.string().trim().max(2000).default(""),
    }).parse(raw);
    await logActivity(ctx, { action: "added", summary: `added the competitor ${input.name}`, href: "/app/competitors" });
    const limit = PLANS[ctx.plan].maxCompetitors;
    const existing = await ctx.db.select("competitor_profiles", { where: { workspace_id: ctx.workspace.id }, columns: ["id"] });
    if (existing.length >= limit) {
      throw new ActionError(limit ? `Your plan tracks up to ${limit} competitors.` : "Competitor Intelligence is available on Pro and above.");
    }
    let website: string;
    try {
      website = validatePublicUrl(input.website_url).toString();
    } catch (error) {
      throw new ActionError((error as Error).message);
    }
    const [row] = await ctx.db.insert<{ id: string }>("competitor_profiles", { ...input, website_url: website, workspace_id: ctx.workspace.id });
    revalidatePath("/app/competitors");
    return { id: row.id };
  });
}

export async function deleteCompetitor(id: string): Promise<ActionResult> {
  return safely(async () => {
    const ctx = await workspaceForAction();
    await ctx.db.remove("competitor_profiles", { id: Id.parse(id), workspace_id: ctx.workspace.id });
    revalidatePath("/app/competitors");
    return undefined;
  });
}

export async function deleteCompetitorReport(id: string): Promise<ActionResult> {
  return safely(async () => {
    const ctx = await workspaceForAction();
    await ctx.db.remove("competitor_reports", { id: Id.parse(id), workspace_id: ctx.workspace.id });
    revalidatePath("/app/competitors");
    return undefined;
  });
}

// Strategist -------------------------------------------------------------------

export async function deleteThread(id: string): Promise<ActionResult> {
  return safely(async () => {
    const ctx = await workspaceForAction();
    await ctx.db.remove("strategist_threads", { id: Id.parse(id), workspace_id: ctx.workspace.id });
    revalidatePath("/app/strategist");
    return undefined;
  });
}

// Metrics & goals --------------------------------------------------------------

export async function addMetric(key: string): Promise<ActionResult> {
  return safely(async () => {
    const ctx = await workspaceForAction();
    const def = ALL_METRICS.find((m) => m.key === key);
    if (!def) throw new ActionError("Unknown metric.");
    await ctx.db.upsert("metrics", {
      workspace_id: ctx.workspace.id,
      key: def.key,
      label: def.label,
      unit: def.unit,
      higher_is_better: def.higherIsBetter,
    }, "workspace_id,key");
    revalidatePath("/app/analytics");
    return undefined;
  });
}

export async function removeMetric(id: string): Promise<ActionResult> {
  return safely(async () => {
    const ctx = await workspaceForAction();
    await ctx.db.remove("metrics", { id: Id.parse(id), workspace_id: ctx.workspace.id });
    revalidatePath("/app/analytics");
    return undefined;
  });
}

export async function recordMetric(raw: unknown): Promise<ActionResult> {
  return safely(async () => {
    const ctx = await workspaceForAction();
    const input = z.object({
      metric_id: Id,
      period_date: DateStr,
      value: z.coerce.number({ error: "Enter a number." }).finite("Enter a number."),
      note: z.string().trim().max(500).default(""),
    }).parse(raw);
    const metric = await ctx.db.one("metrics", { id: input.metric_id, workspace_id: ctx.workspace.id });
    if (!metric) throw new ActionError("That metric wasn't found.");
    await ctx.db.upsert("metric_snapshots", { ...input, workspace_id: ctx.workspace.id, is_demo: false, source: "manual" }, "metric_id,period_date");
    await logActivity(ctx, { action: "recorded", summary: "recorded a new metric value", entityType: "metric", entityId: input.metric_id, href: "/app/analytics" });
    const { emitEvent } = await import("@/lib/automation/engine");
    await emitEvent(ctx.workspace.id, "metric_recorded", { entityId: input.metric_id, metricId: input.metric_id, title: `New value: ${input.value}`, href: "/app/analytics" }).catch((e) => console.error("Automation event failed:", e.message));
    revalidatePath("/app/analytics");
    revalidatePath("/app");
    return undefined;
  });
}

export async function deleteSnapshot(id: string): Promise<ActionResult> {
  return safely(async () => {
    const ctx = await workspaceForAction();
    await ctx.db.remove("metric_snapshots", { id: Id.parse(id), workspace_id: ctx.workspace.id });
    revalidatePath("/app/analytics");
    return undefined;
  });
}

/** Adds clearly labeled sample data so the dashboard can be explored before real numbers exist. */
export async function loadDemoMetrics(): Promise<ActionResult> {
  return safely(async () => {
    const ctx = await workspaceForAction();
    const demo = [
      { key: "visitors", label: "Website visitors (demo)", unit: "number", higher_is_better: true, values: [4200, 4550, 4380, 4900, 5240, 5610] },
      { key: "conversion_rate", label: "Conversion rate (demo)", unit: "percent", higher_is_better: true, values: [1.6, 1.7, 1.5, 1.9, 2.1, 2.0] },
      { key: "revenue", label: "Revenue (demo)", unit: "currency", higher_is_better: true, values: [8200, 8900, 8400, 9800, 11200, 11900] },
    ];
    const existing = await ctx.db.select<Metric>("metrics", { where: { workspace_id: ctx.workspace.id, key: demo.map((d) => d.key) } });
    if (existing.some((m) => !m.is_demo)) {
      throw new ActionError("You already track some of these metrics, so demo data wasn't added. Remove them first, or just add your real numbers.");
    }
    const today = new Date();
    for (const d of demo) {
      const [metric] = await ctx.db.upsert<Metric>("metrics", {
        workspace_id: ctx.workspace.id, key: d.key, label: d.label, unit: d.unit, higher_is_better: d.higher_is_better, is_demo: true,
      }, "workspace_id,key");
      await ctx.db.upsert("metric_snapshots", d.values.map((value, i) => ({
        workspace_id: ctx.workspace.id,
        metric_id: metric.id,
        period_date: isoDate(addDays(today, (i - d.values.length + 1) * 30)),
        value,
        is_demo: true,
      })), "metric_id,period_date");
    }
    revalidatePath("/app/analytics");
    revalidatePath("/app");
    return undefined;
  });
}

export async function clearDemoMetrics(): Promise<ActionResult> {
  return safely(async () => {
    const ctx = await workspaceForAction();
    await ctx.db.remove("metrics", { workspace_id: ctx.workspace.id, is_demo: true });
    revalidatePath("/app/analytics");
    revalidatePath("/app");
    return undefined;
  });
}

const GoalFields = z.object({
  title: z.string().trim().min(1, "Describe the goal.").max(200),
  description: z.string().trim().max(1000).default(""),
  metric_id: Id.nullable().default(null),
  target_value: z.number().finite().nullable().default(null),
  target_date: DateStr.nullable().default(null),
});

export async function createGoal(raw: unknown): Promise<ActionResult> {
  return safely(async () => {
    const ctx = await workspaceForAction();
    const input = GoalFields.parse(raw);
    if (input.metric_id && !(await ctx.db.one("metrics", { id: input.metric_id, workspace_id: ctx.workspace.id }))) {
      throw new ActionError("That metric wasn't found.");
    }
    await ctx.db.insert("business_goals", { ...input, workspace_id: ctx.workspace.id });
    revalidatePath("/app/analytics");
    revalidatePath("/app");
    return undefined;
  });
}

export async function setGoalStatus(id: string, status: "active" | "achieved" | "archived"): Promise<ActionResult> {
  return safely(async () => {
    const ctx = await workspaceForAction();
    await ctx.db.update("business_goals", { id: Id.parse(id), workspace_id: ctx.workspace.id }, { status: z.enum(["active", "achieved", "archived"]).parse(status) });
    revalidatePath("/app/analytics");
    return undefined;
  });
}

export async function deleteGoal(id: string): Promise<ActionResult> {
  return safely(async () => {
    const ctx = await workspaceForAction();
    await ctx.db.remove("business_goals", { id: Id.parse(id), workspace_id: ctx.workspace.id });
    revalidatePath("/app/analytics");
    return undefined;
  });
}

// Notifications ----------------------------------------------------------------

export async function markNotificationsRead(): Promise<ActionResult> {
  return safely(async () => {
    const ctx = await workspaceForAction("read");
    await ctx.db.update("notifications", { workspace_id: ctx.workspace.id, read_at: null }, { read_at: new Date().toISOString() });
    revalidatePath("/app", "layout");
    return undefined;
  });
}

// Integrations -----------------------------------------------------------------

export async function registerIntegrationInterest(provider: string): Promise<ActionResult> {
  return safely(async () => {
    const ctx = await workspaceForAction();
    await ctx.db.upsert("integrations", { workspace_id: ctx.workspace.id, provider: z.string().max(40).parse(provider), status: "interested" }, "workspace_id,provider");
    revalidatePath("/app/settings");
    return undefined;
  });
}
