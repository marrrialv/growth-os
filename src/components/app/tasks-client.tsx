"use client";

import { AnimatePresence, LayoutGroup, motion } from "motion/react";
import { CalendarDays, Check, Circle, CircleDot, CircleSlash, Columns3, FolderPlus, GanttChart, ListChecks, Plus, Repeat, Trash2, UserRound } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { AppSelect } from "@/components/ui/app-select";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { createProject, createTask, deleteProject, deleteTask, loadTaskDependencies, setTaskDependencies, updateTask } from "@/lib/actions/work";
import { MODULES, PRIORITIES, TASK_STATUSES, type ModuleId, type Priority, type Project, type Task, type TaskStatus } from "@/lib/domain";
import { leafBurst } from "@/lib/confetti";
import { addDays, cn, formatDate, isoDate } from "@/lib/utils";
import { Comments } from "./comments";
import { ConfirmDialog, EmptyState, Field, PriorityBadge, toastAction } from "./primitives";

const STATUS_ICON: Record<TaskStatus, React.ComponentType<{ className?: string }>> = {
  todo: Circle,
  in_progress: CircleDot,
  blocked: CircleSlash,
  done: Check,
};
const PRIORITY_RANK: Record<Priority, number> = { urgent: 0, high: 1, medium: 2, low: 3 };
const label = (s: string) => s[0].toUpperCase() + s.slice(1);

type MemberOption = { id: string; name: string };

export function TasksClient({ initialTasks, projects, initialProject, members, canEdit }: { initialTasks: Task[]; projects: Project[]; initialProject: string | null; members: MemberOption[]; canEdit: boolean }) {
  const router = useRouter();
  const [tasks, setTasks] = useState(initialTasks);
  const [view, setView] = useState<"board" | "dates" | "timeline">("board");
  const [person, setPerson] = useState("all");
  const [projectFilter, setProjectFilter] = useState(initialProject ?? "all");
  const [editing, setEditing] = useState<Task | "new" | null>(null);
  const [newProject, setNewProject] = useState(false);
  const [deleteProjectOpen, setDeleteProjectOpen] = useState(false);

  // Server revalidation can bring in new tasks; keep the local copy in step.
  const [lastInitial, setLastInitial] = useState(initialTasks);
  if (initialTasks !== lastInitial) {
    setLastInitial(initialTasks);
    setTasks(initialTasks);
  }

  const visible = useMemo(() => {
    const byProject = projectFilter === "all" ? tasks : tasks.filter((t) => (projectFilter === "none" ? !t.project_id : t.project_id === projectFilter));
    const filtered = person === "all" ? byProject : byProject.filter((t) => (person === "none" ? !t.assignee_id : t.assignee_id === person));
    return [...filtered].sort((a, b) => PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority] || (a.due_date ?? "9").localeCompare(b.due_date ?? "9"));
  }, [tasks, projectFilter, person]);

  /** Applies the change immediately, then reverts if the server refuses it. */
  const patch = async (task: Task, changes: Partial<Task>) => {
    if (!canEdit) return;
    const before = tasks;
    setTasks((all) => all.map((t) => (t.id === task.id ? { ...t, ...changes } : t)));
    const { ok } = await toastAction(updateTask(task.id, changes));
    if (!ok) {
      setTasks(before);
      return false;
    }
    // Finishing a repeating task creates the next one, which only the server knows about.
    if (changes.status === "done" && task.recurrence !== "none") router.refresh();
    return true;
  };

  const projectName = (id: string | null) => projects.find((p) => p.id === id)?.name;

  return (
    <div>
      <div className="mb-5 flex flex-wrap items-center gap-2">
        <div className="bg-muted flex rounded-lg p-0.5" role="group" aria-label="View">
          {([["board", Columns3, "By status"], ["dates", CalendarDays, "By date"], ["timeline", GanttChart, "Timeline"]] as const).map(([id, Icon, text]) => (
            <button key={id} onClick={() => setView(id)} aria-pressed={view === id} className={cn("relative flex items-center gap-1.5 rounded-md px-2.5 py-1 text-[0.8125rem] transition-colors", view !== id && "text-muted-foreground hover:text-foreground")}>
              {view === id && <motion.span layoutId="tasks-view" className="bg-card absolute inset-0 rounded-md shadow-sm" />}
              <Icon className="relative size-3.5" />
              <span className="relative">{text}</span>
            </button>
          ))}
        </div>
        <div className="w-52">
          <AppSelect
            aria-label="Filter by project"
            value={projectFilter}
            onChange={setProjectFilter}
            options={[{ value: "all", label: "All projects" }, { value: "none", label: "No project" }, ...projects.map((p) => ({ value: p.id, label: p.name }))]}
          />
        </div>
        {members.length > 1 && (
          <div className="w-40">
            <AppSelect aria-label="Filter by person" value={person} onChange={setPerson} options={[{ value: "all", label: "Everyone" }, { value: "none", label: "Unassigned" }, ...members.map((m) => ({ value: m.id, label: m.name }))]} />
          </div>
        )}
        <Button variant="ghost" size="sm" onClick={() => setNewProject(true)}><FolderPlus /> New project</Button>
        {projectFilter !== "all" && projectFilter !== "none" && (
          <Button variant="ghost" size="sm" onClick={() => setDeleteProjectOpen(true)}><Trash2 /> Delete project</Button>
        )}
        <Button className="ml-auto" onClick={() => setEditing("new")}><Plus /> New task</Button>
      </div>

      {tasks.length === 0 ? (
        <EmptyState
          icon={ListChecks}
          title="No tasks yet"
          body="Generate a growth plan to fill this in, turn a recommendation into a task, or add your own."
          action={
            <div className="flex gap-2">
              <Link href="/app/planner" className="bg-primary text-primary-foreground hover:bg-forest-ink inline-flex h-9 items-center rounded-lg px-3.5 text-sm font-medium transition-colors">Create a plan</Link>
              <Button variant="outline" onClick={() => setEditing("new")}>Add a task</Button>
            </div>
          }
          className="min-h-80 justify-center"
        />
      ) : view === "board" ? (
        <LayoutGroup>
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
            {TASK_STATUSES.map((status) => {
              const items = visible.filter((t) => t.status === status.id);
              const Icon = STATUS_ICON[status.id];
              return (
                <section key={status.id} className="bg-secondary/40 min-w-0 rounded-xl p-2" aria-label={status.label}>
                  <h2 className="flex items-center gap-1.5 px-1.5 py-1 text-[0.8125rem] font-medium">
                    <Icon className={cn("size-3.5", status.id === "done" ? "text-primary" : "text-muted-foreground")} />
                    {status.label}
                    <span className="text-muted-foreground ml-0.5 text-xs font-normal tabular-nums">{items.length}</span>
                  </h2>
                  <ul className="mt-1 min-h-14 space-y-1.5">
                    <AnimatePresence initial={false}>
                      {items.map((task) => (
                        <TaskCard key={task.id} task={task} project={projectName(task.project_id)} assignee={members.find((m) => m.id === task.assignee_id)?.name} onOpen={() => setEditing(task)} onStatus={(s) => patch(task, { status: s })} />
                      ))}
                    </AnimatePresence>
                  </ul>
                </section>
              );
            })}
          </div>
        </LayoutGroup>
      ) : view === "timeline" ? (
        <Timeline tasks={visible} projects={projects} onOpen={setEditing} />
      ) : (
        <DateView tasks={visible} onOpen={setEditing} onStatus={(t, s) => patch(t, { status: s })} />
      )}

      <TaskDialog
        key={editing === "new" ? "new" : editing?.id ?? "closed"}
        task={editing}
        projects={projects}
        members={members}
        allTasks={tasks}
        canEdit={canEdit}
        defaultProject={projectFilter !== "all" && projectFilter !== "none" ? projectFilter : null}
        onClose={() => setEditing(null)}
        onSaved={(saved) => {
          setTasks((all) => (all.some((t) => t.id === saved.id) ? all.map((t) => (t.id === saved.id ? saved : t)) : [saved, ...all]));
          setEditing(null);
        }}
        onDeleted={(id) => {
          setTasks((all) => all.filter((t) => t.id !== id));
          setEditing(null);
        }}
      />

      <NewProjectDialog open={newProject} onOpenChange={setNewProject} onCreated={(id) => { setProjectFilter(id); router.refresh(); }} />
      <ConfirmDialog
        open={deleteProjectOpen}
        onOpenChange={setDeleteProjectOpen}
        title={`Delete ${projectName(projectFilter) ?? "this project"}?`}
        body="Its tasks stay in place, without a project."
        onConfirm={async () => {
          const { ok } = await toastAction(deleteProject(projectFilter), "Project deleted");
          if (ok) {
            setTasks((all) => all.map((t) => (t.project_id === projectFilter ? { ...t, project_id: null } : t)));
            setProjectFilter("all");
            router.refresh();
          }
        }}
      />
    </div>
  );
}

function TaskCard({ task, project, assignee, onOpen, onStatus }: { task: Task; project?: string; assignee?: string; onOpen: () => void; onStatus: (s: TaskStatus) => Promise<boolean | undefined> }) {
  const overdue = task.due_date && task.status !== "done" && task.due_date < isoDate();
  return (
    <motion.li
      layout
      layoutId={task.id}
      initial={{ opacity: 0, scale: 0.97 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.97 }}
      transition={{ type: "spring", stiffness: 420, damping: 34 }}
      className="bg-card group rounded-lg border p-2.5 shadow-[var(--shadow-panel)]"
    >
      <div className="flex items-start gap-2">
        <StatusToggle status={task.status} onChange={onStatus} />
        <button onClick={onOpen} className="min-w-0 flex-1 text-left">
          <span className={cn("block text-[0.8125rem] leading-snug font-medium", task.status === "done" && "text-muted-foreground line-through")}>{task.title}</span>
        </button>
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-1.5 pl-6">
        <PriorityBadge priority={task.priority} />
        {task.due_date && <span className={cn("text-[0.6875rem] tabular-nums", overdue ? "text-destructive" : "text-muted-foreground")}>{formatDate(task.due_date, { month: "short", day: "numeric" })}</span>}
        {task.recurrence !== "none" && <span className="text-muted-foreground inline-flex items-center gap-0.5 text-[0.6875rem]" title={`Repeats ${task.recurrence}`}><Repeat className="size-2.5" /> {task.recurrence}</span>}
        {assignee && <span className="text-muted-foreground inline-flex max-w-full items-center gap-0.5 truncate text-[0.6875rem]"><UserRound className="size-2.5" /> {assignee}</span>}
        {project && <span className="text-muted-foreground max-w-full truncate text-[0.6875rem]">{project}</span>}
      </div>
    </motion.li>
  );
}

/** One click completes a task; another reopens it. Other statuses are set in the board column or the dialog. */
function StatusToggle({ status, onChange }: { status: TaskStatus; onChange: (s: TaskStatus) => Promise<boolean | undefined> }) {
  const done = status === "done";
  return (
    <button
      onClick={async (event) => {
        const { clientX, clientY } = event;
        const accepted = await onChange(done ? "todo" : "done");
        if (accepted && !done) leafBurst(clientX, clientY, 18);
      }}
      aria-label={done ? "Reopen task" : "Complete task"}
      aria-pressed={done}
      className={cn("mt-px flex size-4 shrink-0 items-center justify-center rounded-full border transition-colors", done ? "bg-primary border-primary text-primary-foreground" : "border-input hover:border-primary")}
    >
      <AnimatePresence initial={false}>
        {done && (
          <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }} exit={{ scale: 0 }} transition={{ type: "spring", stiffness: 600, damping: 28 }}>
            <Check className="size-2.5" />
          </motion.span>
        )}
      </AnimatePresence>
    </button>
  );
}

function DateView({ tasks, onOpen, onStatus }: { tasks: Task[]; onOpen: (t: Task) => void; onStatus: (t: Task, s: TaskStatus) => Promise<boolean | undefined> }) {
  const today = isoDate();
  const weekEnd = isoDate(addDays(new Date(), 7));
  const open = tasks.filter((t) => t.status !== "done");
  const groups: [string, Task[]][] = [
    ["Overdue", open.filter((t) => t.due_date && t.due_date < today)],
    ["Today", open.filter((t) => t.due_date === today)],
    ["Next 7 days", open.filter((t) => t.due_date && t.due_date > today && t.due_date <= weekEnd)],
    ["Later", open.filter((t) => t.due_date && t.due_date > weekEnd)],
    ["No date", open.filter((t) => !t.due_date)],
    ["Completed", tasks.filter((t) => t.status === "done")],
  ];
  return (
    <div className="space-y-5">
      {groups.filter(([, items]) => items.length).map(([title, items]) => (
        <section key={title}>
          <h2 className={cn("section-label mb-1.5 px-1", title === "Overdue" && "text-destructive")}>{title} · {items.length}</h2>
          <ul className="panel divide-y">
            {[...items].sort((a, b) => (a.due_date ?? "9").localeCompare(b.due_date ?? "9")).map((task) => (
              <li key={task.id} className="flex items-center gap-2.5 px-3 py-2">
                <StatusToggle status={task.status} onChange={(s) => onStatus(task, s)} />
                <button onClick={() => onOpen(task)} className={cn("min-w-0 flex-1 truncate text-left text-[0.8125rem]", task.status === "done" && "text-muted-foreground line-through")}>{task.title}</button>
                <PriorityBadge priority={task.priority} />
                <span className="text-muted-foreground w-14 shrink-0 text-right text-xs tabular-nums">{task.due_date ? formatDate(task.due_date, { month: "short", day: "numeric" }) : ""}</span>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

/** Dated work per project on a shared time axis, from today to the latest due date. */
function Timeline({ tasks, projects, onOpen }: { tasks: Task[]; projects: Project[]; onOpen: (t: Task) => void }) {
  const dated = tasks.filter((t) => t.due_date);
  if (!dated.length) return <p className="text-muted-foreground rounded-xl border border-dashed px-4 py-10 text-center text-[0.8125rem]">Add due dates to see tasks on a timeline.</p>;
  const today = isoDate();
  const dates = dated.map((t) => t.due_date!).sort();
  const start = dates[0] < today ? dates[0] : today;
  const end = dates[dates.length - 1] > today ? dates[dates.length - 1] : today;
  const span = Math.max(1, (new Date(end).getTime() - new Date(start).getTime()) / 86400_000);
  const position = (date: string) => ((new Date(date).getTime() - new Date(start).getTime()) / 86400_000 / span) * 100;
  const groups = [...projects.map((p) => ({ id: p.id as string | null, name: p.name, target: p.target_date })), { id: null, name: "No project", target: null }]
    .map((g) => ({ ...g, rows: dated.filter((t) => t.project_id === g.id).sort((a, b) => a.due_date!.localeCompare(b.due_date!)) }))
    .filter((g) => g.rows.length);
  return (
    <div className="panel overflow-x-auto p-4">
      <div className="min-w-[36rem] space-y-5">
        <div className="text-muted-foreground flex justify-between text-xs tabular-nums"><span>{formatDate(start, { month: "short", day: "numeric" })}</span><span>{formatDate(end, { month: "short", day: "numeric" })}</span></div>
        {groups.map((group) => {
          const done = group.rows.filter((t) => t.status === "done").length;
          return (
            <section key={group.id ?? "none"}>
              <h2 className="mb-1.5 flex items-baseline justify-between gap-3 text-[0.8125rem] font-medium">{group.name}<span className="text-muted-foreground text-xs font-normal tabular-nums">{done} of {group.rows.length} done{group.target ? `, target ${formatDate(group.target, { month: "short", day: "numeric" })}` : ""}</span></h2>
              <ul className="relative space-y-1">
                <li className="bg-primary/50 absolute inset-y-0 w-px" style={{ left: `${position(today)}%` }} aria-hidden title="Today" />
                {group.rows.map((task) => {
                  const overdue = task.status !== "done" && task.due_date! < today;
                  return (
                    <li key={task.id} className="relative h-6">
                      <button onClick={() => onOpen(task)} title={`${task.title}, due ${formatDate(task.due_date)}`} className={cn("absolute top-0 flex h-6 max-w-[45%] items-center gap-1 truncate rounded-md border px-1.5 text-[0.6875rem] transition-colors", task.status === "done" ? "text-muted-foreground bg-muted line-through" : overdue ? "bg-clay-soft text-clay-ink border-transparent" : "bg-card hover:border-primary")} style={position(task.due_date!) > 55 ? { right: `${100 - position(task.due_date!)}%` } : { left: `${position(task.due_date!)}%` }}>
                        <span className="truncate">{task.title}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </section>
          );
        })}
      </div>
    </div>
  );
}

function TaskDialog({
  task,
  projects,
  members,
  allTasks,
  canEdit,
  defaultProject,
  onClose,
  onSaved,
  onDeleted,
}: {
  task: Task | "new" | null;
  projects: Project[];
  members: MemberOption[];
  allTasks: Task[];
  canEdit: boolean;
  defaultProject: string | null;
  onClose: () => void;
  onSaved: (t: Task) => void;
  onDeleted: (id: string) => void;
}) {
  const existing = task && task !== "new" ? task : null;
  const [title, setTitle] = useState(existing?.title ?? "");
  const [description, setDescription] = useState(existing?.description ?? "");
  const [priority, setPriority] = useState<string>(existing?.priority ?? "medium");
  const [status, setStatus] = useState<string>(existing?.status ?? "todo");
  const [dueDate, setDueDate] = useState(existing?.due_date ?? "");
  const [module, setModule] = useState<string>(existing?.related_module ?? "general");
  const [outcome, setOutcome] = useState(existing?.expected_outcome ?? "");
  const [notes, setNotes] = useState(existing?.notes ?? "");
  const [project, setProject] = useState(existing?.project_id ?? defaultProject ?? "none");
  const [assignee, setAssignee] = useState(existing?.assignee_id ?? "none");
  const [recurrence, setRecurrence] = useState<string>(existing?.recurrence ?? "none");
  const [dependsOn, setDependsOn] = useState<string[]>([]);
  const [confirm, setConfirm] = useState(false);
  const [pending, start] = useTransition();

  useEffect(() => {
    if (!existing) return;
    let live = true;
    void loadTaskDependencies(existing.id).then((result) => {
      if (live && result.ok) setDependsOn(result.data);
    });
    return () => {
      live = false;
    };
    // Loads once per opened task. The dialog is keyed by task id.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const moduleLink = existing && existing.related_module !== "general" ? MODULES[existing.related_module as ModuleId] : null;

  return (
    <>
      <Dialog open={Boolean(task)} onOpenChange={(open) => !open && onClose()}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-xl">
          <DialogHeader><DialogTitle>{existing ? "Edit task" : "New task"}</DialogTitle></DialogHeader>
          <form
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              start(async () => {
                const fields = {
                  title,
                  description,
                  priority,
                  status,
                  due_date: dueDate || null,
                  related_module: module,
                  expected_outcome: outcome,
                  notes,
                  project_id: project === "none" ? null : project,
                  assignee_id: assignee === "none" ? null : assignee,
                  recurrence,
                };
                // Links are saved first, so finishing a task checks what it waits on now.
                if (existing) {
                  const links = await toastAction(setTaskDependencies(existing.id, dependsOn));
                  if (!links.ok) return;
                }
                const { ok, data } = await toastAction<Task>(existing ? updateTask(existing.id, fields) : createTask(fields), existing ? "Task updated" : "Task added");
                if (ok && data) {
                  if (!existing && dependsOn.length) await toastAction(setTaskDependencies(data.id, dependsOn));
                  onSaved(data);
                }
              });
            }}
          >
            <Field label="Title" htmlFor="task-title"><Input id="task-title" value={title} onChange={(e) => setTitle(e.target.value)} required autoFocus /></Field>
            <Field label="Description" htmlFor="task-desc"><Textarea id="task-desc" rows={4} value={description} onChange={(e) => setDescription(e.target.value)} /></Field>
            <div className="grid gap-3 sm:grid-cols-3">
              <Field label="Priority" htmlFor="task-priority"><AppSelect id="task-priority" value={priority} onChange={setPriority} options={PRIORITIES.map((p) => ({ value: p, label: label(p) }))} /></Field>
              <Field label="Status" htmlFor="task-status"><AppSelect id="task-status" value={status} onChange={setStatus} options={TASK_STATUSES.map((s) => ({ value: s.id, label: s.label }))} /></Field>
              <Field label="Due date" htmlFor="task-due"><Input id="task-due" type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} /></Field>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Project" htmlFor="task-project"><AppSelect id="task-project" value={project} onChange={setProject} options={[{ value: "none", label: "No project" }, ...projects.map((p) => ({ value: p.id, label: p.name }))]} /></Field>
              <Field label="Related module" htmlFor="task-module"><AppSelect id="task-module" value={module} onChange={setModule} options={Object.entries(MODULES).map(([value, m]) => ({ value, label: m.label }))} /></Field>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Assigned to" htmlFor="task-assignee"><AppSelect id="task-assignee" value={assignee} onChange={setAssignee} options={[{ value: "none", label: "Nobody" }, ...members.map((m) => ({ value: m.id, label: m.name }))]} /></Field>
              <Field label="Repeats" htmlFor="task-repeat" hint="When finished, the next one is created automatically."><AppSelect id="task-repeat" value={recurrence} onChange={setRecurrence} options={[{ value: "none", label: "Doesn't repeat" }, { value: "daily", label: "Daily" }, { value: "weekly", label: "Weekly" }, { value: "monthly", label: "Monthly" }]} /></Field>
            </div>
            <fieldset>
              <legend className="text-[0.8125rem] font-medium">Waiting on</legend>
              <p className="text-muted-foreground text-xs">This can&apos;t be marked done until these are finished.</p>
              {dependsOn.length > 0 && (
                <ul className="mt-1.5 flex flex-wrap gap-1.5">
                  {dependsOn.map((id) => {
                    const blocker = allTasks.find((t) => t.id === id);
                    return (
                      <li key={id} className="bg-muted flex items-center gap-1 rounded-md py-0.5 pr-1 pl-1.5 text-xs">
                        <span className={cn("max-w-52 truncate", blocker?.status === "done" && "line-through")}>{blocker?.title ?? "Task"}</span>
                        <button type="button" onClick={() => setDependsOn((d) => d.filter((x) => x !== id))} aria-label={`Stop waiting on ${blocker?.title ?? "this task"}`}><Trash2 className="size-3" /></button>
                      </li>
                    );
                  })}
                </ul>
              )}
              <div className="mt-1.5">
                <AppSelect aria-label="Add a task to wait on" placeholder="Add a task to wait on" value="" onChange={(id) => setDependsOn((d) => (d.includes(id) ? d : [...d, id]))} options={allTasks.filter((t) => t.id !== existing?.id && t.status !== "done" && !dependsOn.includes(t.id)).slice(0, 100).map((t) => ({ value: t.id, label: t.title }))} />
              </div>
            </fieldset>
            <Field label="Expected outcome" htmlFor="task-outcome"><Input id="task-outcome" value={outcome} onChange={(e) => setOutcome(e.target.value)} /></Field>
            <Field label="Notes" htmlFor="task-notes"><Textarea id="task-notes" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} /></Field>
            {existing && <Comments entityType="task" entityId={existing.id} />}
            <DialogFooter className="items-center sm:justify-between">
              <div className="flex items-center gap-3">
                {existing && canEdit && <Button type="button" variant="ghost" size="sm" onClick={() => setConfirm(true)}><Trash2 /> Delete</Button>}
                {moduleLink && <Link href={moduleLink.href} className="text-muted-foreground hover:text-foreground text-xs transition-colors">Open {moduleLink.label}</Link>}
              </div>
              {canEdit && <Button type="submit" disabled={pending}>{pending ? "Saving…" : existing ? "Save changes" : "Add task"}</Button>}
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
      {existing && (
        <ConfirmDialog
          open={confirm}
          onOpenChange={setConfirm}
          title="Delete this task?"
          body={`"${existing.title}" will be permanently removed.`}
          onConfirm={async () => {
            const { ok } = await toastAction(deleteTask(existing.id), "Task deleted");
            if (ok) onDeleted(existing.id);
          }}
        />
      )}
    </>
  );
}

function NewProjectDialog({ open, onOpenChange, onCreated }: { open: boolean; onOpenChange: (open: boolean) => void; onCreated: (id: string) => void }) {
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [pending, start] = useTransition();
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader><DialogTitle>New project</DialogTitle></DialogHeader>
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            start(async () => {
              const { ok, data } = await toastAction(createProject({ name, description }), "Project created");
              if (ok && data) {
                setName("");
                setDescription("");
                onOpenChange(false);
                onCreated(data.id);
              }
            });
          }}
        >
          <Field label="Name" htmlFor="project-name"><Input id="project-name" value={name} onChange={(e) => setName(e.target.value)} required autoFocus /></Field>
          <Field label="Description" htmlFor="project-desc"><Textarea id="project-desc" rows={2} value={description} onChange={(e) => setDescription(e.target.value)} /></Field>
          <DialogFooter><Button type="submit" disabled={pending || !name.trim()}>{pending ? "Creating…" : "Create project"}</Button></DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
