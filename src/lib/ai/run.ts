import "server-only";
import { ZodError } from "zod";
import { getAdminDb } from "@/lib/db";
import { PLANS, minimumPlanFor, planHasFeature } from "@/lib/billing/plans";
import { buildBusinessContext } from "@/lib/context/engine";
import { sendEmail } from "@/lib/email";
import { isAiConfigured, publicEnv, serverEnv } from "@/lib/env";
import { currentPeriodMonth, notify, usageThisMonth } from "@/lib/workspace";
import { callModel, type ModelUsage } from "./provider";
import { WORKFLOWS } from "./registry";
import { type RunEnv, type RunEvent, type RunResult, WorkflowError } from "./types";

/** Per-instance burst protection. Monthly credit limits are enforced separately below. */
const recent = new Map<string, number[]>();
const WINDOW_MS = 60_000;
const MAX_PER_WINDOW = 20;

function checkRateLimit(userId: string) {
  const now = Date.now();
  const hits = (recent.get(userId) ?? []).filter((t) => now - t < WINDOW_MS);
  if (hits.length >= MAX_PER_WINDOW) {
    throw new WorkflowError("That's a lot of requests. Please wait a minute and try again.", "rate_limited");
  }
  hits.push(now);
  recent.set(userId, hits);
}

/**
 * Runs one AI workflow end to end: access checks, context retrieval, model call
 * (or labeled fallback), validation, persistence, and usage accounting.
 */
export async function runWorkflow(
  workflowId: string,
  rawInput: unknown,
  env: RunEnv,
  emit: (event: RunEvent) => void = () => {},
): Promise<RunResult> {
  const workflow = WORKFLOWS[workflowId];
  if (!workflow) throw new WorkflowError("Unknown workflow.", "invalid_input");

  let input: unknown;
  try {
    input = workflow.input.parse(rawInput);
  } catch (error) {
    if (error instanceof ZodError) {
      throw new WorkflowError(error.issues[0]?.message ?? "Please check your input.", "invalid_input");
    }
    throw error;
  }

  if (workflow.feature && !planHasFeature(env.plan, workflow.feature)) {
    const needed = minimumPlanFor(workflow.feature);
    throw new WorkflowError(`${workflow.label} is available on the ${needed.name} plan and above.`, "plan_required");
  }
  checkRateLimit(env.userId);

  const aiEnabled = isAiConfigured();
  if (aiEnabled) {
    const usage = await usageThisMonth(env.workspaceId);
    const allowance = PLANS[env.plan].creditsPerMonth;
    if (usage.credits + workflow.credits > allowance) {
      throw new WorkflowError(`You've used ${usage.credits} of ${allowance} credits this month. Upgrade your plan or wait for next month's allowance.`, "credit_limit");
    }
  }

  const stage = (index: number) => emit({ type: "stage", index, label: workflow.stages[index] });
  const lastStage = workflow.stages.length - 1;
  stage(0);

  const context = await buildBusinessContext(env.db, env.workspaceId, env.business, workflow.scopes);
  if (lastStage >= 3) stage(1);
  const extra = workflow.prepare ? await workflow.prepare(input, env) : undefined;
  stage(Math.max(1, lastStage - 1));

  const admin = getAdminDb();
  const started = Date.now();
  const [generation] = await admin.insert<{ id: string }>("ai_generations", {
    workspace_id: env.workspaceId,
    user_id: env.userId,
    workflow: workflow.id,
    model: aiEnabled ? serverEnv().aiModel : "fallback",
    is_fallback: !aiEnabled,
    context_sources: context.sources,
  });

  try {
    let output: unknown;
    let usage: ModelUsage | null = null;
    if (aiEnabled) {
      const response = await callModel({
        system: workflow.system,
        context: context.text,
        prompt: workflow.prompt(input, extra),
        effort: workflow.effort,
        maxTokens: workflow.maxTokens,
        schema: workflow.output,
      });
      output = response.output;
      usage = response.usage;
    } else {
      output = workflow.output.parse(workflow.fallback(input, extra, env));
    }

    stage(lastStage);
    const persisted = await workflow.persist(output, input, extra, {
      ...env,
      generationId: generation.id,
      isFallback: !aiEnabled,
    });

    await admin.update("ai_generations", { id: generation.id }, {
      status: "succeeded",
      model: usage?.model ?? "fallback",
      input_tokens: usage?.inputTokens ?? 0,
      output_tokens: usage?.outputTokens ?? 0,
      cache_read_tokens: usage?.cacheReadTokens ?? 0,
      cache_write_tokens: usage?.cacheWriteTokens ?? 0,
      cost_usd: usage?.costUsd ?? 0,
      duration_ms: Date.now() - started,
    });
    await admin.insert("usage_ledger", {
      workspace_id: env.workspaceId,
      user_id: env.userId,
      generation_id: generation.id,
      workflow: workflow.id,
      // Preview output costs nothing; audits still count toward the monthly audit allowance when charged.
      credits: aiEnabled ? workflow.credits : 0,
      period_month: currentPeriodMonth(),
    });
    if (persisted.notify) {
      const profile = await admin.one<{ email: string; preferences: { inAppNotifications?: boolean; emailAuditReady?: boolean } }>("profiles", { id: env.userId });
      if (profile?.preferences?.inAppNotifications !== false) {
        await notify(env.workspaceId, { ...persisted.notify, href: persisted.href, kind: "workflow", userId: env.userId });
      }
      if (workflow.id === "website_audit" && profile?.email && profile.preferences?.emailAuditReady !== false) {
        await sendEmail({
          to: profile.email,
          subject: `Your website audit is ready: ${persisted.notify.body ?? ""}`,
          text: `Your audit is ready to read.\n\n${publicEnv.appUrl}${persisted.href ?? "/app/intelligence"}`,
        });
      }
    }

    return {
      generationId: generation.id,
      isFallback: !aiEnabled,
      output: persisted.output ?? output,
      sources: context.sources,
      id: persisted.id,
      href: persisted.href,
    };
  } catch (error) {
    await admin
      .update("ai_generations", { id: generation.id }, {
        status: "failed",
        error_code: error instanceof WorkflowError ? error.code : "unknown",
        duration_ms: Date.now() - started,
      })
      .catch(() => {});
    throw error;
  }
}
