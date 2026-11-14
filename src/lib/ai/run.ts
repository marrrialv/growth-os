import "server-only";
import { ZodError } from "zod";
import { getAdminDb } from "@/lib/db";
import { allowRequest } from "@/lib/rate-limit";
import { PLANS, minimumPlanFor, planHasFeature } from "@/lib/billing/plans";
import { buildBusinessContext } from "@/lib/context/engine";
import { sendEmail } from "@/lib/email";
import { isAiConfigured, publicEnv } from "@/lib/env";
import { currentPeriodMonth, notify } from "@/lib/workspace";
import { callModel, modelFor, type ModelUsage } from "./provider";
import { WORKFLOWS } from "./registry";
import { type RunEnv, type RunEvent, type RunResult, WorkflowError } from "./types";


/**
 * Runs one AI workflow end to end: access checks, context retrieval, model call
 * (or labeled fallback), validation, persistence, and usage accounting.
 */
export async function runWorkflow(
  workflowId: string,
  rawInput: unknown,
  env: RunEnv,
  emit: (event: RunEvent) => void = () => {},
  options: { fromAutomation?: boolean } = {},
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
  if (!(await allowRequest(`ai:${env.userId}`, 20, 60))) {
    throw new WorkflowError("That's a lot of requests. Please wait a minute and try again.", "rate_limited");
  }

  const aiEnabled = isAiConfigured();
  const allowance = PLANS[env.plan].creditsPerMonth;
  let ledgerId: string | null = null;
  if (aiEnabled) {
    // A hard stop on real cost, separate from credits, so an unusually expensive month can't run away.
    const costs = await getAdminDb().select<{ cost_usd: number }>("ai_generations", { where: { workspace_id: env.workspaceId, created_at: { gte: currentPeriodMonth() } }, columns: ["cost_usd"] });
    if (costs.reduce((sum, row) => sum + Number(row.cost_usd), 0) >= PLANS[env.plan].costCapUsd) {
      console.error(`Workspace ${env.workspaceId} reached its AI cost limit.`);
      throw new WorkflowError("This workspace has reached its AI usage limit for the month. Upgrade your plan or wait for next month.", "credit_limit");
    }
    // Reserved atomically, so simultaneous requests can't exceed the allowance. Refunded on failure.
    ledgerId = await getAdminDb().rpc<string | null>("reserve_credits", {
      p_workspace: env.workspaceId,
      p_user: env.userId,
      p_workflow: workflow.id,
      p_credits: workflow.credits,
      p_allowance: allowance,
      p_period: currentPeriodMonth(),
    });
    if (!ledgerId) {
      throw new WorkflowError(`You've used your ${allowance} credits this month. Upgrade your plan or wait for next month's allowance.`, "credit_limit");
    }
  }

  const stage = (index: number) => emit({ type: "stage", index, label: workflow.stages[index] });
  const lastStage = workflow.stages.length - 1;
  stage(0);

  const refund = async () => {
    if (ledgerId) await getAdminDb().remove("usage_ledger", { id: ledgerId }).catch(() => {});
  };
  let context: Awaited<ReturnType<typeof buildBusinessContext>>;
  let extra: unknown;
  try {
    context = await buildBusinessContext(env.db, env.workspaceId, env.business, workflow.scopes);
    if (lastStage >= 3) stage(1);
    extra = workflow.prepare ? await workflow.prepare(input, env) : undefined;
  } catch (error) {
    await refund();
    throw error;
  }
  stage(Math.max(1, lastStage - 1));

  const admin = getAdminDb();
  const started = Date.now();
  const [generation] = await admin.insert<{ id: string }>("ai_generations", {
    workspace_id: env.workspaceId,
    user_id: env.userId,
    workflow: workflow.id,
    model: aiEnabled ? modelFor(workflow.id) : "fallback",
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
        images: workflow.images?.(input, extra),
        model: modelFor(workflow.id),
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
    if (ledgerId) {
      await admin.update("usage_ledger", { id: ledgerId }, { generation_id: generation.id });
    } else {
      await admin.insert("usage_ledger", {
        workspace_id: env.workspaceId,
        user_id: env.userId,
        generation_id: generation.id,
        workflow: workflow.id,
        credits: 0,
        period_month: currentPeriodMonth(),
      });
    }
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

    if (!options.fromAutomation) {
      // Loaded here because the automation engine runs workflows too.
      const { emitEvent } = await import("@/lib/automation/engine");
      const payload = (workflow.eventPayload?.(persisted.output ?? output) ?? {}) as Record<string, unknown>;
      await emitEvent(env.workspaceId, `workflow:${workflow.id}`, { ...payload, entityId: persisted.id ?? generation.id, href: persisted.href }).catch((e) => console.error("Automation event failed:", e.message));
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
    await refund();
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
