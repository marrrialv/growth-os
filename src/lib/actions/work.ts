"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { MODULE_IDS, PRIORITIES, type RecommendationRow, type Task } from "@/lib/domain";
import type { Db } from "@/lib/db";
import { isoDate, addDays, truncate } from "@/lib/utils";
import { ActionError, logActivity, notify, workspaceForAction } from "@/lib/workspace";
import { parsePatch } from "@/lib/validation";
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
  assignee_id: Id.nullable().default(null),
  recurrence: z.enum(["none", "daily", "weekly", "monthly"]).default("none"),
});

/** Assignees must belong to this workspace: RLS only checks the row's workspace, not who it points at. */
async function assertAssignee(db: Db, workspaceId: string, userId: string | null | undefined) {
  if (!userId) return;
  const member = await db.one("workspace_members", { workspace_id: workspaceId, user_id: userId });
  if (!member) throw new ActionError("That person isn't a member of this workspace.");
}

const RECURRENCE_DAYS = { daily: 1, weekly: 7, monthly: 30 } as const;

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
    await assertAssignee(ctx.db, ctx.workspace.id, input.assignee_id);
    const [task] = await ctx.db.insert<Task>("tasks", {
      ...input,
      workspace_id: ctx.workspace.id,
      created_by: ctx.user.id,
      completed_at: input.status === "done" ? new Date().toISOString() : null,
    });
    await logActivity(ctx, { action: "created", summary: `added the task "${task.title}"`, entityType: "task", entityId: task.id, href: "/app/tasks" });
    if (task.assignee_id && task.assignee_id !== ctx.user.id) {
      await notify(ctx.workspace.id, { userId: task.assignee_id, title: `You were assigned "${task.title}"`, href: "/app/tasks", kind: "assignment" });
    }
    revalidateWork();
    return task;
  });
}

export async function updateTask(id: string, raw: unknown): Promise<ActionResult<Task>> {
  return safely(async () => {
    const ctx = await workspaceForAction();
    const patch = parsePatch(TaskFields, raw);
    await assertProject(ctx.db, ctx.workspace.id, patch.project_id);
    await assertAssignee(ctx.db, ctx.workspace.id, patch.assignee_id);
    const taskId = Id.parse(id);
    const before = await ctx.db.one<Task>("tasks", { id: taskId, workspace_id: ctx.workspace.id });
    if (!before) throw new ActionError("That task no longer exists.");
    const finishing = patch.status === "done" && before.status !== "done";
    if (finishing) {
      const blockers = await openBlockers(ctx.db, ctx.workspace.id, taskId);
      if (blockers.length) throw new ActionError(`Finish "${blockers[0].title}" first. This task depends on it.`);
    }
    const fields: Record<string, unknown> = { ...patch };
    if (patch.status) fields.completed_at = patch.status === "done" ? new Date().toISOString() : null;
    const [task] = await ctx.db.update<Task>("tasks", { id: taskId, workspace_id: ctx.workspace.id }, fields);
    if (!task) throw new ActionError("That task no longer exists.");
    if (finishing) {
      await logActivity(ctx, { action: "completed", summary: `completed "${task.title}"`, entityType: "task", entityId: task.id, href: "/app/tasks" });
      if (task.recurrence !== "none") {
        // A recurring task comes back as a fresh copy, so the finished one stays in the history.
        const from = task.due_date && task.due_date > isoDate() ? new Date(task.due_date) : new Date();
        await ctx.db.insert("tasks", {
          workspace_id: ctx.workspace.id,
          project_id: task.project_id,
          title: task.title,
          description: task.description,
          priority: task.priority,
          related_module: task.related_module,
          expected_outcome: task.expected_outcome,
          assignee_id: task.assignee_id,
          recurrence: task.recurrence,
          due_date: isoDate(addDays(from, RECURRENCE_DAYS[task.recurrence])),
          created_by: ctx.user.id,
        });
      }
    } else if (patch.assignee_id && patch.assignee_id !== before.assignee_id && patch.assignee_id !== ctx.user.id) {
      await notify(ctx.workspace.id, { userId: patch.assignee_id, title: `You were assigned "${task.title}"`, href: "/app/tasks", kind: "assignment" });
    }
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

async function openBlockers(db: Db, workspaceId: string, taskId: string) {
  const links = await db.select<{ depends_on_id: string }>("task_dependencies", { where: { workspace_id: workspaceId, task_id: taskId } });
  if (!links.length) return [];
  return db.select<Task>("tasks", { where: { workspace_id: workspaceId, id: links.map((l) => l.depends_on_id), status: { neq: "done" } }, columns: ["id", "title"] });
}

/** Replaces what a task waits on. Refuses anything that would create a loop. */
export async function setTaskDependencies(id: string, dependsOn: string[]): Promise<ActionResult> {
  return safely(async () => {
    const ctx = await workspaceForAction();
    const taskId = Id.parse(id);
    const ids = z.array(Id).max(20).parse(dependsOn).filter((d) => d !== taskId);
    const all = await ctx.db.select<{ task_id: string; depends_on_id: string }>("task_dependencies", { where: { workspace_id: ctx.workspace.id } });
    const graph = new Map<string, string[]>();
    for (const link of all.filter((l) => l.task_id !== taskId)) graph.set(link.task_id, [...(graph.get(link.task_id) ?? []), link.depends_on_id]);
    const seen = new Set<string>();
    const stack = [...ids];
    while (stack.length) {
      const next = stack.pop()!;
      if (next === taskId) throw new ActionError("That would make these tasks wait on each other forever.");
      if (seen.has(next)) continue;
      seen.add(next);
      stack.push(...(graph.get(next) ?? []));
    }
    await ctx.db.remove("task_dependencies", { workspace_id: ctx.workspace.id, task_id: taskId });
    if (ids.length) await ctx.db.insert("task_dependencies", ids.map((depends_on_id) => ({ workspace_id: ctx.workspace.id, task_id: taskId, depends_on_id })));
    revalidateWork();
    return undefined;
  });
}

export async function loadTaskDependencies(id: string) {
  return safely(async () => {
    const ctx = await workspaceForAction("read");
    const rows = await ctx.db.select<{ depends_on_id: string }>("task_dependencies", { where: { workspace_id: ctx.workspace.id, task_id: Id.parse(id) } });
    return rows.map((r) => r.depends_on_id);
  });
}

const ProjectFields = z.object({
  name: z.string().trim().min(1, "Give the project a name.").max(160),
  description: z.string().trim().max(2000).default(""),
  status: z.enum(["active", "completed", "archived"]).default("active"),
  target_date: DateStr.default(null),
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
    await ctx.db.update("projects", { id: Id.parse(id), workspace_id: ctx.workspace.id }, parsePatch(ProjectFields, raw));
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
      recommendation_id: rec.id,
      created_by: ctx.user.id,
    });
    await ctx.db.update("recommendations", { id: rec.id, workspace_id: ctx.workspace.id }, { status: "converted", task_id: task.id });
    await logActivity(ctx, { action: "converted", summary: `turned "${truncate(rec.title, 80)}" into a task`, entityType: "task", entityId: task.id, href: "/app/tasks" });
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
