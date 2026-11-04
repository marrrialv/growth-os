"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { MODULE_IDS, PRIORITIES, type RecommendationRow, type Task } from "@/lib/domain";
import type { Db } from "@/lib/db";
import { isoDate, addDays, truncate } from "@/lib/utils";
import { ActionError, workspaceForAction } from "@/lib/workspace";
import { type ActionResult, safely } from "./result";

const Id = z.string().uuid();
const DateStr = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use a valid date.").nullable();

const TaskFields = z.object({
  title: z.string().trim().min(1, "Give the task a title.").max(300),
  description: z.string().trim().max(5000).default(""),
  priority: z.enum(PRIORITIES).default("medium"),
  status: z.enum(["todo", "in_progress", "blocked", "done"]).default("todo"),
  due_date: DateStr.default(null),
  related_module: z.enum(MODULE_IDS).default("general"),
  expected_outcome: z.string().trim().max(1000).default(""),
  notes: z.string().trim().max(5000).default(""),
  project_id: Id.nullable().default(null),
});

async function assertProject(db: Db, workspaceId: string, projectId: string | null | undefined) {
  if (!projectId) return;
  const project = await db.one("projects", { id: projectId, workspace_id: workspaceId });
  if (!project) throw new ActionError("That project wasn't found in this workspace.");
}

function revalidateWork() {
  revalidatePath("/app/tasks");
  revalidatePath("/app/planner");
  revalidatePath("/app");
}

export async function createTask(raw: unknown): Promise<ActionResult<Task>> {
  return safely(async () => {
    const ctx = await workspaceForAction();
    const input = TaskFields.parse(raw);
    await assertProject(ctx.db, ctx.workspace.id, input.project_id);
    const [task] = await ctx.db.insert<Task>("tasks", {
      ...input,
      workspace_id: ctx.workspace.id,
      created_by: ctx.user.id,
      completed_at: input.status === "done" ? new Date().toISOString() : null,
    });
    revalidateWork();
    return task;
  });
}

export async function updateTask(id: string, raw: unknown): Promise<ActionResult<Task>> {
  return safely(async () => {
    const ctx = await workspaceForAction();
    const patch = TaskFields.partial().parse(raw);
    await assertProject(ctx.db, ctx.workspace.id, patch.project_id);
    const fields: Record<string, unknown> = { ...patch };
    if (patch.status) fields.completed_at = patch.status === "done" ? new Date().toISOString() : null;
    const [task] = await ctx.db.update<Task>("tasks", { id: Id.parse(id), workspace_id: ctx.workspace.id }, fields);
    if (!task) throw new ActionError("That task no longer exists.");
    revalidateWork();
    return task;
  });
}

export async function deleteTask(id: string): Promise<ActionResult> {
  return safely(async () => {
    const ctx = await workspaceForAction();
    await ctx.db.remove("tasks", { id: Id.parse(id), workspace_id: ctx.workspace.id });
    revalidateWork();
    return undefined;
  });
}

const ProjectFields = z.object({
  name: z.string().trim().min(1, "Give the project a name.").max(160),
  description: z.string().trim().max(2000).default(""),
  status: z.enum(["active", "completed", "archived"]).default("active"),
});

export async function createProject(raw: unknown): Promise<ActionResult<{ id: string; name: string }>> {
  return safely(async () => {
    const ctx = await workspaceForAction();
    const [project] = await ctx.db.insert<{ id: string; name: string }>("projects", { ...ProjectFields.parse(raw), workspace_id: ctx.workspace.id });
    revalidateWork();
    return project;
  });
}

export async function updateProject(id: string, raw: unknown): Promise<ActionResult> {
  return safely(async () => {
    const ctx = await workspaceForAction();
    await ctx.db.update("projects", { id: Id.parse(id), workspace_id: ctx.workspace.id }, ProjectFields.partial().parse(raw));
    revalidateWork();
    return undefined;
  });
}

export async function deleteProject(id: string): Promise<ActionResult> {
  return safely(async () => {
    const ctx = await workspaceForAction();
    await ctx.db.remove("projects", { id: Id.parse(id), workspace_id: ctx.workspace.id });
    revalidateWork();
    return undefined;
  });
}

/** Turns a saved recommendation into a task. Safe to call twice: the second call returns the same task. */
export async function convertRecommendation(id: string): Promise<ActionResult<{ taskId: string }>> {
  return safely(async () => {
    const ctx = await workspaceForAction();
    const rec = await ctx.db.one<RecommendationRow>("recommendations", { id: Id.parse(id), workspace_id: ctx.workspace.id });
    if (!rec) throw new ActionError("That recommendation wasn't found.");
    if (rec.task_id) return { taskId: rec.task_id };
    const days = rec.priority === "urgent" ? 2 : rec.priority === "high" ? 7 : rec.priority === "medium" ? 14 : 30;
    const description = [
      rec.what,
      rec.why && `Why: ${rec.why}`,
      rec.steps.length ? `Steps:\n${rec.steps.map((s, i) => `${i + 1}. ${s}`).join("\n")}` : "",
      rec.assumptions.length ? `Assumes: ${rec.assumptions.join("; ")}` : "",
    ].filter(Boolean).join("\n\n");
    const [task] = await ctx.db.insert<Task>("tasks", {
      workspace_id: ctx.workspace.id,
      title: truncate(rec.title, 300),
      description,
      priority: rec.priority,
      due_date: isoDate(addDays(new Date(), days)),
      related_module: rec.related_module,
      expected_outcome: rec.success_measure || rec.expected_benefit,
      created_by: ctx.user.id,
    });
    await ctx.db.update("recommendations", { id: rec.id, workspace_id: ctx.workspace.id }, { status: "converted", task_id: task.id });
    revalidateWork();
    return { taskId: task.id };
  });
}

export async function dismissRecommendation(id: string): Promise<ActionResult> {
  return safely(async () => {
    const ctx = await workspaceForAction();
    await ctx.db.update("recommendations", { id: Id.parse(id), workspace_id: ctx.workspace.id }, { status: "dismissed" });
    revalidatePath("/app");
    return undefined;
  });
}

export async function updatePlanStatus(id: string, status: "active" | "completed" | "archived"): Promise<ActionResult> {
  return safely(async () => {
    const ctx = await workspaceForAction();
    await ctx.db.update("growth_plans", { id: Id.parse(id), workspace_id: ctx.workspace.id }, { status: z.enum(["active", "completed", "archived"]).parse(status) });
    revalidateWork();
    return undefined;
  });
}

export async function deletePlan(id: string, withTasks: boolean): Promise<ActionResult> {
  return safely(async () => {
    const ctx = await workspaceForAction();
    const planId = Id.parse(id);
    if (withTasks) await ctx.db.remove("tasks", { plan_id: planId, workspace_id: ctx.workspace.id });
    await ctx.db.remove("growth_plans", { id: planId, workspace_id: ctx.workspace.id });
    revalidateWork();
    return undefined;
  });
}
