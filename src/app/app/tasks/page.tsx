import type { Metadata } from "next";
import { PageHeader } from "@/components/app/primitives";
import { TasksClient } from "@/components/app/tasks-client";
import type { Project, Task } from "@/lib/domain";
import { requireWorkspace } from "@/lib/workspace";

export const metadata: Metadata = { title: "Projects & Tasks" };

export default async function TasksPage({ searchParams }: { searchParams: Promise<{ project?: string }> }) {
  const { db, workspace, role } = await requireWorkspace();
  const { project } = await searchParams;
  const [tasks, projects, memberRows] = await Promise.all([
    db.select<Task>("tasks", { where: { workspace_id: workspace.id }, order: [{ column: "created_at", ascending: false }], limit: 500 }),
    db.select<Project>("projects", { where: { workspace_id: workspace.id, status: "active" }, order: [{ column: "created_at", ascending: false }] }),
    db.select<{ user_id: string }>("workspace_members", { where: { workspace_id: workspace.id }, columns: ["user_id"] }),
  ]);
  const profiles = await db.select<{ id: string; full_name: string; email: string }>("profiles", { where: { id: memberRows.map((m) => m.user_id) }, columns: ["id", "full_name", "email"] });
  const members = profiles.map((p) => ({ id: p.id, name: p.full_name || p.email }));
  return (
    <>
      <PageHeader title="Projects & Tasks" description="Everything you've decided to do, from plans, recommendations and your own ideas." />
      <TasksClient initialTasks={tasks} projects={projects} initialProject={project ?? null} members={members} canEdit={role !== "viewer"} />
    </>
  );
}
