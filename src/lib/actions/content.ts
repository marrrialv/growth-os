"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { GeneratedAsset } from "@/lib/domain";
import { addDays, isoDate, truncate } from "@/lib/utils";
import { ActionError, workspaceForAction } from "@/lib/workspace";
import { type ActionResult, safely } from "./result";

const DAY_INDEX: Record<string, number> = { Sunday: 0, Monday: 1, Tuesday: 2, Wednesday: 3, Thursday: 4, Friday: 5, Saturday: 6 };

type PlanPost = {
  day: string;
  platform: string;
  format: string;
  idea: string;
  hook: string;
  pov: { perspective: string; how_to_do_it: string };
  structure: { label: string; show: string; say: string }[];
  visuals: { image_direction: string; framing: string; style: string; avoid: string };
  writing: { caption: string };
  checklist: string[];
  how_to_measure: string;
  task_id?: string;
};

/** The next time this weekday comes up, today included. */
function nextDay(day: string, from = new Date()) {
  const target = DAY_INDEX[day] ?? from.getDay();
  return addDays(from, (target - from.getDay() + 7) % 7);
}

function taskDescription(post: PlanPost) {
  return [
    `Hook: ${post.hook}`,
    `Point of view: ${post.pov.perspective}. ${post.pov.how_to_do_it}`,
    `Structure:\n${post.structure.map((s) => `${s.label}: show ${s.show}. Say: ${s.say}`).join("\n")}`,
    `Image direction: ${post.visuals.image_direction} (${post.visuals.framing}). ${post.visuals.style}. Avoid: ${post.visuals.avoid}.`,
    `Caption:\n${post.writing.caption}`,
    `To do:\n${post.checklist.map((c) => `- ${c}`).join("\n")}`,
  ].join("\n\n");
}

/** Turns posts into dated tasks in one project. Posts that already have a task are skipped, so this is safe to repeat. */
export async function addPostsToTasks(assetId: string, indexes: number[] | null): Promise<ActionResult<{ added: number; taskIds: Record<number, string> }>> {
  return safely(async () => {
    const ctx = await workspaceForAction();
    const id = z.string().uuid().parse(assetId);
    const asset = await ctx.db.one<GeneratedAsset>("generated_assets", { id, workspace_id: ctx.workspace.id, module: "content" });
    if (!asset) throw new ActionError("That content plan wasn't found.");
    const content = asset.content as { title?: string; posts: PlanPost[]; project_id?: string };

    let projectId = content.project_id;
    if (!projectId) {
      const [project] = await ctx.db.insert<{ id: string }>("projects", {
        workspace_id: ctx.workspace.id,
        name: truncate(content.title ?? "Content plan", 150),
        description: "Posts from your Content Planner.",
      });
      projectId = project.id;
    }

    const wanted = indexes ?? content.posts.map((_, i) => i);
    const posts = [...content.posts];
    const taskIds: Record<number, string> = {};
    let added = 0;
    for (const index of wanted) {
      const post = posts[index];
      if (!post) continue;
      if (post.task_id) {
        taskIds[index] = post.task_id;
        continue;
      }
      const [task] = await ctx.db.insert<{ id: string }>("tasks", {
        workspace_id: ctx.workspace.id,
        project_id: projectId,
        title: truncate(`${post.platform} ${post.format.toLowerCase()}: ${post.idea}`, 300),
        description: taskDescription(post),
        priority: "medium",
        due_date: isoDate(nextDay(post.day)),
        related_module: "content",
        expected_outcome: `Published. ${post.how_to_measure}`,
        created_by: ctx.user.id,
      });
      posts[index] = { ...post, task_id: task.id };
      taskIds[index] = task.id;
      added += 1;
    }
    await ctx.db.update("generated_assets", { id, workspace_id: ctx.workspace.id }, { content: { ...content, posts, project_id: projectId } });
    revalidatePath("/app/tasks");
    revalidatePath("/app/content");
    revalidatePath("/app");
    return { added, taskIds };
  });
}
