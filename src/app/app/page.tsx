import { ArrowRight, ArrowUpRight, BarChart3, CalendarClock, Clapperboard, ListChecks, MessagesSquare, Target } from "lucide-react";
import Link from "next/link";
import { EvidenceBadge, PriorityBadge } from "@/components/app/primitives";
import { GrowthLoop, type LoopStage } from "@/components/app/growth-loop";
import { Sparkline } from "@/components/app/sparkline";
import { Sprout } from "@/components/sprout";
import { buttonVariants } from "@/components/ui/button";
import { buildSeries, goalProgress } from "@/lib/analytics";
import type { Audit, GeneratedAsset, Goal, GrowthPlan, Metric, MetricSnapshot, RecommendationRow, Task } from "@/lib/domain";
import { MODULES, type ModuleId } from "@/lib/domain";
import { cn, formatDate, formatMetric, hostnameOf, isoDate, timeAgo } from "@/lib/utils";
import { requireWorkspace } from "@/lib/workspace";

const STAGE_NEXT: Record<string, { title: string; why: string }> = {
  understand: { title: "Run a website audit", why: "It reads your live site and gives every other module real observations to work from." },
  strategize: { title: "Ask the Strategist what to fix first", why: "Talk through what you've found and decide what matters most." },
  create: { title: "Create your first marketing asset", why: "Turn what you've learned into marketing you can actually use." },
  plan: { title: "Generate a growth plan", why: "Turn your recommendations into a short plan of dated tasks." },
  execute: { title: "Finish your first task", why: "Advice only helps once it's done. One finished task gets things moving." },
  measure: { title: "Enter your KPIs", why: "Record your current numbers so you can see whether the work is paying off." },
};

export default async function OverviewPage() {
  const { db, workspace, business, user } = await requireWorkspace();
  const ws = workspace.id;
  const [launchAssets, audits, assets, plans, tasks, recs, metrics, snapshots, goals, threads] = await Promise.all([
    db.select<GeneratedAsset>("generated_assets", { where: { workspace_id: ws, module: "launch" }, order: [{ column: "created_at", ascending: false }], limit: 1 }),
    db.select<Audit>("audits", { where: { workspace_id: ws }, order: [{ column: "created_at", ascending: false }], limit: 1, columns: ["id", "url", "title", "created_at", "is_fallback"] }),
    db.select<GeneratedAsset>("generated_assets", { where: { workspace_id: ws }, order: [{ column: "created_at", ascending: false }], limit: 5, columns: ["id", "title", "module", "created_at"] }),
    db.select<GrowthPlan>("growth_plans", { where: { workspace_id: ws, status: "active" }, order: [{ column: "created_at", ascending: false }], limit: 1 }),
    db.select<Task>("tasks", { where: { workspace_id: ws }, order: [{ column: "due_date" }], limit: 200 }),
    db.select<RecommendationRow>("recommendations", { where: { workspace_id: ws, status: "open" }, order: [{ column: "created_at", ascending: false }], limit: 4 }),
    db.select<Metric>("metrics", { where: { workspace_id: ws } }),
    db.select<MetricSnapshot>("metric_snapshots", { where: { workspace_id: ws } }),
    db.select<Goal>("business_goals", { where: { workspace_id: ws, status: "active" }, limit: 4 }),
    db.select("strategist_threads", { where: { workspace_id: ws }, limit: 1, columns: ["id"] }),
  ]);

  const created = assets.filter((a) => a.module !== "launch");
  const today = isoDate();
  const open = tasks.filter((t) => t.status !== "done");
  const done = tasks.filter((t) => t.status === "done");
  const dueSoon = open.filter((t) => t.due_date).slice(0, 5);
  const series = buildSeries(metrics, snapshots).filter((s) => s.latest !== null);
  const progress = goalProgress(goals, series);
  const audit = audits[0];
  const plan = plans[0];

  const stages: LoopStage[] = [
    { id: "understand", label: "Understand", detail: audit ? `Audited ${hostnameOf(audit.url)}` : "Run a website audit", href: "/app/intelligence", done: Boolean(audit) },
    { id: "strategize", label: "Strategize", detail: threads.length ? "Strategist in use" : "Ask the Strategist", href: "/app/strategist", done: threads.length > 0 },
    { id: "create", label: "Create", detail: created.length ? `${created.length}${created.length === 5 ? "+" : ""} saved assets` : "Generate an asset", href: "/app/marketing", done: created.length > 0 },
    { id: "plan", label: "Plan", detail: plan ? `${plan.horizon}-day plan active` : "Generate a plan", href: "/app/planner", done: Boolean(plan) },
    { id: "execute", label: "Execute", detail: tasks.length ? `${done.length} of ${tasks.length} tasks done` : "Finish a task", href: "/app/tasks", done: done.length > 0 },
    { id: "measure", label: "Measure", detail: series.length ? `${series.length} metric${series.length === 1 ? "" : "s"} tracked` : "Enter your KPIs", href: "/app/analytics", done: series.length > 0 },
  ];

  // The saved suggestion only stands until that step is done; after that, the next open stage leads.
  const saved = business!.next_action;
  const savedStage = saved ? stages.find((s) => s.href === MODULES[saved.module as ModuleId]?.href) : null;
  const firstOpen = stages.find((s) => !s.done);
  const beginner = business!.marketing_experience === "beginner";
  const pathSteps = (launchAssets[0]?.content as { phases?: { steps: { title: string; explanation: string; task_id: string }[] }[] } | undefined)?.phases?.flatMap((p) => p.steps) ?? [];
  const pathDone = pathSteps.filter((s) => tasks.find((t) => t.id === s.task_id)?.status === "done").length;
  const nextPathStep = pathSteps.find((s) => tasks.find((t) => t.id === s.task_id)?.status !== "done");
  const pathOpen = beginner && (!pathSteps.length || Boolean(nextPathStep));
  const nextAction = pathOpen
    ? nextPathStep
      ? { title: nextPathStep.title, why: nextPathStep.explanation }
      : { title: "Build your Launch Path", why: "You don't need to know anything about marketing. It lays out what to do first, step by step, in plain English." }
    : saved && savedStage && !savedStage.done
      ? saved
      : firstOpen
        ? STAGE_NEXT[firstOpen.id]
        : null;
  const nextHref = pathOpen ? "/app/launch" : saved && nextAction === saved ? savedStage!.href : firstOpen?.href ?? "/app";
  const firstName = user.fullName.split(" ")[0];
  const isDemo = series.some((s) => s.metric.is_demo);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex items-center gap-4">
          <Sprout size={56} mood="happy" className="float-slow hidden sm:block" />
          <div>
          <p className="text-muted-foreground font-mono text-xs">{formatDate(new Date(), { weekday: "long", month: "long", day: "numeric" })}</p>
          <h1 className="display mt-1 text-[2.25rem]">{firstName ? `Good to see you, ${firstName}.` : `Welcome to ${business!.name}.`}</h1>
          </div>
        </div>
      </div>

      {!pathOpen && <GrowthLoop stages={stages} />}

      <div className="grid gap-5 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <div className="min-w-0 space-y-5">
          {nextAction && (
            <section className="bg-charcoal text-on-charcoal grid-lines flex flex-wrap items-center justify-between gap-5 rounded-xl p-5 md:p-6">
              <div className="min-w-0 max-w-lg">
                <p className="text-on-charcoal-muted text-[0.6875rem] font-medium tracking-[0.08em] uppercase">{pathOpen && pathSteps.length ? `Your Launch Path: step ${pathDone + 1} of ${pathSteps.length}` : "Suggested next step"}</p>
                <p className="mt-1.5 text-[1.0625rem] font-medium tracking-tight">{nextAction.title}</p>
                <p className="text-on-charcoal-muted mt-1 text-[0.8125rem] leading-relaxed">{nextAction.why}</p>
              </div>
              <Link href={nextHref} className="bg-on-charcoal text-charcoal inline-flex h-9 items-center gap-1.5 rounded-lg px-3.5 text-sm font-medium transition-colors hover:bg-white active:scale-[0.985]">
                Open <ArrowRight className="size-3.5" />
              </Link>
            </section>
          )}

          {beginner && series.length === 0 ? (
            <section className="grid gap-3 sm:grid-cols-2">
              <Link href="/app/content" className="panel hover:border-primary group p-4 transition-colors">
                <Clapperboard className="text-primary size-5 transition-transform duration-200 group-hover:-rotate-6" />
                <p className="mt-3 text-sm font-medium">What should I post?</p>
                <p className="text-muted-foreground mt-1 text-[0.8125rem] leading-relaxed">Get your posts for the week, including what to film and exactly what to write.</p>
              </Link>
              <Link href="/app/strategist" className="panel hover:border-primary group p-4 transition-colors">
                <MessagesSquare className="text-primary size-5 transition-transform duration-200 group-hover:-rotate-6" />
                <p className="mt-3 text-sm font-medium">Ask anything</p>
                <p className="text-muted-foreground mt-1 text-[0.8125rem] leading-relaxed">Stuck or confused? Ask in your own words. There are no silly questions.</p>
              </Link>
            </section>
          ) : (
          <section className="panel">
            <Header title="Performance" href="/app/analytics" link="Analytics" note={isDemo ? "Includes demo data" : undefined} />
            {series.length === 0 ? (
              <Empty icon={BarChart3} text="Nothing to show yet. Add your KPIs to see trends here." href="/app/analytics" action="Add metrics" />
            ) : (
              <div className="bg-border grid grid-cols-[repeat(auto-fit,minmax(11rem,1fr))] gap-px overflow-hidden rounded-b-xl">
                {series.slice(0, 3).map((s) => (
                  <div key={s.metric.id} className="bg-card p-4">
                    <p className="text-muted-foreground truncate text-xs">{s.metric.label}</p>
                    <p className="mt-1 text-[1.375rem] font-medium tracking-tight tabular-nums">{formatMetric(s.latest!, s.metric.unit)}</p>
                    <div className="mt-1 flex items-center justify-between gap-2">
                      <span className={cn("text-xs tabular-nums", s.improving === true ? "text-primary" : s.improving === false ? "text-destructive" : "text-muted-foreground")}>
                        {s.change === null ? "No prior period" : `${s.change > 0 ? "+" : ""}${s.change.toFixed(1)}% vs previous`}
                      </span>
                    </div>
                    <Sparkline values={s.points.map((p) => p.value)} className="mt-2 h-7 w-full" />
                  </div>
                ))}
              </div>
            )}
          </section>
          )}

          {!(beginner && recs.length === 0) && (
          <section className="panel">
            <Header title="Open recommendations" href="/app/library?type=recommendations" link="All" />
            {recs.length === 0 ? (
              <Empty icon={ListChecks} text="Recommendations from audits and the Strategist collect here until you act on them." href="/app/intelligence" action="Run an audit" />
            ) : (
              <ul className="divide-y">
                {recs.map((rec) => (
                  <li key={rec.id} className="flex items-start gap-3 px-4 py-3">
                    <div className="min-w-0 flex-1">
                      <p className="text-[0.8125rem] font-medium">{rec.title}</p>
                      <p className="text-muted-foreground mt-0.5 line-clamp-1 text-xs">{rec.why}</p>
                    </div>
                    <PriorityBadge priority={rec.priority} />
                  </li>
                ))}
              </ul>
            )}
          </section>
          )}
        </div>

        <div className="min-w-0 space-y-5">
          <section className="panel">
            <Header title="Coming up" href="/app/tasks" link="All tasks" />
            {dueSoon.length === 0 ? (
              <Empty icon={CalendarClock} text="No dated tasks yet. A growth plan will fill this in." href="/app/planner" action="Create a plan" />
            ) : (
              <ul className="divide-y">
                {dueSoon.map((task) => {
                  const overdue = task.due_date! < today;
                  return (
                    <li key={task.id} className="flex items-center gap-3 px-4 py-2.5">
                      <span className="min-w-0 flex-1 truncate text-[0.8125rem]">{task.title}</span>
                      <span className={cn("shrink-0 text-xs tabular-nums", overdue ? "text-destructive" : "text-muted-foreground")}>
                        {overdue ? "Overdue" : formatDate(task.due_date, { month: "short", day: "numeric" })}
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          <section className="panel">
            <Header title="Goals" href="/app/analytics" link="Manage" />
            {progress.length === 0 ? (
              <Empty icon={Target} text={business!.main_goal ? `From your profile: "${business!.main_goal}". Connect it to a metric to track progress.` : "Set a goal and connect it to a metric."} href="/app/analytics" action="Add a goal" />
            ) : (
              <ul className="divide-y">
                {progress.map(({ goal, percent, current, series: s }) => (
                  <li key={goal.id} className="px-4 py-3">
                    <p className="text-[0.8125rem] font-medium">{goal.title}</p>
                    {percent !== null ? (
                      <>
                        <div className="bg-secondary mt-2 h-1 overflow-hidden rounded-full"><div className="bg-primary h-full rounded-full" style={{ width: `${percent}%` }} /></div>
                        <p className="text-muted-foreground mt-1 text-xs tabular-nums">
                          {formatMetric(current!, s!.metric.unit)} of {formatMetric(goal.target_value!, s!.metric.unit)}
                        </p>
                      </>
                    ) : (
                      <p className="text-muted-foreground mt-0.5 text-xs">Not connected to data yet</p>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </section>

          {audit && (
            <section className="panel p-4">
              <p className="section-label">Latest audit</p>
              <Link href={`/app/intelligence?audit=${audit.id}`} className="group mt-2 flex items-start justify-between gap-3">
                <span className="min-w-0">
                  <span className="block truncate text-[0.8125rem] font-medium">{hostnameOf(audit.url)}</span>
                  <span className="text-muted-foreground text-xs">{timeAgo(audit.created_at)}</span>
                </span>
                <ArrowUpRight className="text-muted-foreground size-4 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
              </Link>
              {audit.is_fallback && <div className="mt-2"><EvidenceBadge level="verified" /> <span className="text-muted-foreground text-xs">Rule-based checks only</span></div>}
            </section>
          )}
        </div>
      </div>
    </div>
  );
}

function Header({ title, href, link, note }: { title: string; href: string; link: string; note?: string }) {
  return (
    <div className="flex items-center justify-between gap-3 border-b px-4 py-3">
      <h2 className="text-[0.8125rem] font-medium">
        {title}
        {note && <span className="bg-amber-soft text-amber-ink ml-2 rounded-md px-1.5 py-0.5 text-[0.6875rem] font-medium">{note}</span>}
      </h2>
      <Link href={href} className="text-muted-foreground hover:text-foreground text-xs transition-colors">{link}</Link>
    </div>
  );
}

function Empty({ icon: Icon, text, href, action }: { icon: React.ComponentType<{ className?: string }>; text: string; href: string; action: string }) {
  return (
    <div className="flex flex-col items-center px-6 py-8 text-center">
      <Icon className="text-muted-foreground size-4.5" />
      <p className="text-muted-foreground mt-2 max-w-xs text-[0.8125rem] leading-relaxed">{text}</p>
      <Link href={href} className={cn(buttonVariants({ variant: "outline", size: "sm" }), "mt-3")}>{action}</Link>
    </div>
  );
}
