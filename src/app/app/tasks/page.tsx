import type { Metadata } from "next";
import { PageHeader } from "@/components/app/primitives";
import { TasksClient } from "@/components/app/tasks-client";
import type { Project, Task } from "@/lib/domain";
import { requireWorkspace } from "@/lib/workspace";

export const metadata: Metadata = { title: "Projects & Tasks" };

export default async function TasksPage({ searchParams }: { searchParams: Promise<{ project?: string }> }) {
  const { db, workspace } = await requireWorkspace();
  const { project } = await searchParams;
  const [tasks, projects] = await Promise.all([
    db.select<Task>("tasks", { where: { workspace_id: workspace.id }, order: [{ column: "created_at", ascending: false }], limit: 500 }),
    db.select<Project>("projects", { where: { workspace_id: workspace.id, status: "active" }, order: [{ column: "created_at", ascending: false }] }),
  ]);
  return (
    <>
      <PageHeader title="Projects & Tasks" description="Everything you've decided to do, from plans, recommendations and your own ideas." />
      <TasksClient initialTasks={tasks} projects={projects} initialProject={project ?? null} />
    </>
  );
}
