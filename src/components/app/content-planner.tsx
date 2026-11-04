"use client";

import { AnimatePresence, motion } from "motion/react";
import { Camera, Check, ChevronDown, Clapperboard, Clock, Download, ListChecks, ListPlus, PenLine, Target, Trash2, Users, Wand2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { BRANDS, type BrandId } from "@/components/marketing/brand-icons";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { addPostsToTasks } from "@/lib/actions/content";
import { deleteAsset } from "@/lib/actions/library";
import { useWorkflow } from "@/lib/ai/client";
import { downloadText } from "@/lib/ai/views";
import { leafBurst } from "@/lib/confetti";
import type { GeneratedAsset } from "@/lib/domain";
import { cn } from "@/lib/utils";
import { ConfirmDialog, CopyButton, EmptyState, ErrorNote, Field, PreviewBanner, TimeAgo, WorkflowProgress, toastAction } from "./primitives";

const PLATFORMS: { label: string; brand: BrandId }[] = [
  { label: "Instagram", brand: "instagram" },
  { label: "TikTok", brand: "tiktok" },
  { label: "YouTube", brand: "youtube" },
  { label: "LinkedIn", brand: "linkedin" },
  { label: "X", brand: "x" },
  { label: "Facebook", brand: "facebook" },
  { label: "Threads", brand: "threads" },
  { label: "Pinterest", brand: "pinterest" },
];
const GOALS = ["Get my first customers", "Get known by more people", "Get more sales", "Build trust"];
const CAN_MAKE = ["Photos on my phone", "Talking to camera", "No face on camera", "Screen recordings", "Simple graphics", "Text only"];

type Post = {
  day: string;
  platform: string;
  format: string;
  pillar: string;
  idea: string;
  why_this_works: string;
  pov: { perspective: string; how_to_do_it: string };
  hook: string;
  structure: { label: string; show: string; say: string }[];
  visuals: { image_direction: string; framing: string; style: string; avoid: string };
  writing: { caption: string; tone_notes: string };
  call_to_action: string;
  hashtags: string[];
  time_needed: string;
  checklist: string[];
  how_to_measure: string;
  task_id?: string;
};
type Plan = { title: string; strategy: string; pillars: { name: string; why: string; example: string }[]; posts: Post[]; avoid: string[]; assumptions: string[]; project_id?: string };

function planToMarkdown(plan: Plan) {
  return [
    `# ${plan.title}`,
    plan.strategy,
    ...plan.posts.map((p) =>
      [
        `\n## ${p.day}: ${p.platform} ${p.format}`,
        p.idea,
        `**Hook:** ${p.hook}`,
        `**Point of view:** ${p.pov.perspective}. ${p.pov.how_to_do_it}`,
        "**Structure:**",
        ...p.structure.map((s) => `- ${s.label}: show ${s.show}. Say: ${s.say}`),
        `**Image direction:** ${p.visuals.image_direction}. ${p.visuals.framing}. ${p.visuals.style}. Avoid: ${p.visuals.avoid}.`,
        `**Caption:**\n${p.writing.caption}`,
        `**Call to action:** ${p.call_to_action}`,
        p.hashtags.length ? `**Hashtags:** ${p.hashtags.join(" ")}` : "",
        "**Checklist:**",
        ...p.checklist.map((c) => `- [ ] ${c}`),
      ].filter(Boolean).join("\n"),
    ),
  ].join("\n");
}

export function ContentPlanner({ plans, selected, beginner }: { plans: GeneratedAsset[]; selected: GeneratedAsset | null; beginner: boolean }) {
  const router = useRouter();
  const run = useWorkflow("content_plan");
  const saved = (selected?.inputs ?? {}) as { goal?: string; platforms?: string[]; postsPerWeek?: number; canMake?: string[]; details?: string };
  const [goal, setGoal] = useState(saved.goal ?? GOALS[0]);
  const [platforms, setPlatforms] = useState<string[]>(saved.platforms ?? ["Instagram"]);
  const [count, setCount] = useState(saved.postsPerWeek ?? 3);
  const [canMake, setCanMake] = useState<string[]>(saved.canMake ?? ["Photos on my phone"]);
  const [details, setDetails] = useState(saved.details ?? "");
  const [confirm, setConfirm] = useState(false);
  const [adding, startAdding] = useTransition();
  const plan = selected?.content as unknown as Plan | undefined;

  const toggle = (list: string[], value: string, set: (v: string[]) => void) => set(list.includes(value) ? list.filter((x) => x !== value) : [...list, value]);

  const generate = async () => {
    const result = await run.run({ goal, platforms, postsPerWeek: count, canMake, details });
    if (result?.href) {
      router.push(result.href);
      router.refresh();
    }
  };
  const running = run.status === "running";
  const allAdded = plan?.posts.every((p) => p.task_id);

  return (
    <div className="grid gap-6 lg:grid-cols-[20rem_minmax(0,1fr)]">
      <div className="space-y-5 lg:sticky lg:top-20 lg:self-start">
        <div className="panel space-y-4 p-4">
          {beginner && <p className="bg-forest-soft text-forest-ink rounded-lg px-3 py-2 text-xs leading-snug">Not sure what to pick? Choose one platform, three posts, and whatever you feel comfortable making. You can always change it.</p>}
          <fieldset>
            <legend className="text-[0.8125rem] font-medium">What do you want right now?</legend>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {GOALS.map((g) => (
                <button key={g} type="button" aria-pressed={goal === g} onClick={() => setGoal(g)} className={cn("rounded-lg border px-2.5 py-1 text-xs transition-colors", goal === g ? "border-primary bg-forest-soft" : "hover:border-input")}>{g}</button>
              ))}
            </div>
          </fieldset>
          <fieldset>
            <legend className="text-[0.8125rem] font-medium">Where will you post?</legend>
            <div className="mt-2 grid grid-cols-4 gap-1.5">
              {PLATFORMS.map((p) => {
                const on = platforms.includes(p.label);
                const brand = BRANDS[p.brand];
                return (
                  <button key={p.label} type="button" aria-pressed={on} aria-label={p.label} title={p.label} onClick={() => toggle(platforms, p.label, setPlatforms)} className={cn("flex flex-col items-center gap-1 rounded-xl border p-2 transition-all duration-150 active:scale-95", on ? "border-primary bg-forest-soft" : "hover:border-input opacity-70 hover:opacity-100")}>
                    <span className="flex size-7 items-center justify-center rounded-lg bg-white">
                      <svg viewBox="0 0 24 24" className="size-4" fill={brand.color} aria-hidden><path d={brand.path} /></svg>
                    </span>
                    <span className="text-[0.625rem]">{p.label}</span>
                  </button>
                );
              })}
            </div>
          </fieldset>
          <fieldset>
            <legend className="text-[0.8125rem] font-medium">Posts this week</legend>
            <div className="bg-muted mt-2 flex rounded-lg p-0.5">
              {[1, 3, 5, 7].map((n) => (
                <button key={n} type="button" aria-pressed={count === n} onClick={() => setCount(n)} className={cn("relative flex-1 rounded-md py-1 text-xs tabular-nums", count !== n && "text-muted-foreground")}>
                  {count === n && <motion.span layoutId="post-count" className="bg-card absolute inset-0 rounded-md shadow-sm" />}
                  <span className="relative">{n}</span>
                </button>
              ))}
            </div>
          </fieldset>
          <fieldset>
            <legend className="text-[0.8125rem] font-medium">What can you make?</legend>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {CAN_MAKE.map((c) => {
                const on = canMake.includes(c);
                return <button key={c} type="button" aria-pressed={on} onClick={() => toggle(canMake, c, setCanMake)} className={cn("rounded-lg border px-2.5 py-1 text-xs transition-colors", on ? "border-primary bg-forest-soft" : "hover:border-input")}>{c}</button>;
              })}
            </div>
          </fieldset>
          <Field label="Anything else?" htmlFor="content-details">
            <Textarea id="content-details" rows={2} value={details} onChange={(e) => setDetails(e.target.value)} placeholder="A launch date, an offer, something you'd love to talk about…" />
          </Field>
          <Button className="w-full" onClick={generate} disabled={running || platforms.length === 0}><Wand2 /> {running ? "Planning…" : "Tell me what to post"}</Button>
        </div>
        {plans.length > 0 && (
          <div className="panel p-2">
            <p className="section-label px-2 pt-1.5 pb-1">Saved plans</p>
            <ul>
              {plans.map((p) => (
                <li key={p.id}>
                  <Link href={`/app/content?asset=${p.id}`} className={cn("block rounded-lg px-2 py-1.5 transition-colors", selected?.id === p.id ? "bg-secondary" : "hover:bg-muted/70")}>
                    <span className="block truncate text-[0.8125rem]">{p.title}</span>
                    <span className="text-muted-foreground block text-[0.6875rem]"><TimeAgo date={p.created_at} /></span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>

      <div className="min-w-0">
        <AnimatePresence mode="wait">
          {running ? (
            <WorkflowProgress key="progress" state={run} title="Planning your week" />
          ) : (
            <motion.div key={selected?.id ?? "empty"} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
              {run.status === "error" && <div className="mb-4"><ErrorNote message={run.error!} code={run.errorCode} onRetry={generate} /></div>}
              {selected && plan ? (
                <>
                  <PreviewBanner show={selected.is_fallback} />
                  <div className="mb-3 flex flex-wrap items-start justify-between gap-3">
                    <h2 className="font-display min-w-0 text-xl font-semibold tracking-tight">{plan.title}</h2>
                    <div className="flex items-center gap-1.5" data-no-print>
                      <CopyButton text={planToMarkdown(plan)} label="Copy all" className="mr-2" />
                      <Button size="sm" variant="outline" onClick={() => downloadText(`${plan.title}.md`, planToMarkdown(plan))}><Download /> Export</Button>
                      <Button size="sm" variant="ghost" onClick={() => setConfirm(true)} aria-label="Delete plan"><Trash2 /></Button>
                    </div>
                  </div>
                  <p className="prose-output">{plan.strategy}</p>

                  {plan.pillars.length > 0 && (
                    <div className="mt-5 grid gap-2 sm:grid-cols-3">
                      {plan.pillars.map((p) => (
                        <div key={p.name} className="panel p-3">
                          <p className="text-[0.8125rem] font-medium">{p.name}</p>
                          <p className="text-muted-foreground mt-0.5 text-xs leading-snug">{p.why}</p>
                          <p className="mt-1.5 text-xs leading-snug"><span className="text-muted-foreground">e.g.</span> {p.example}</p>
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="mt-6 mb-3 flex flex-wrap items-center justify-between gap-2">
                    <h3 className="section-label">Your posts</h3>
                    <Button
                      size="sm"
                      disabled={adding || allAdded}
                      onClick={(e) => {
                        const { clientX, clientY } = e;
                        startAdding(async () => {
                          const { ok } = await toastAction(addPostsToTasks(selected.id, null), "All posts added to your tasks");
                          if (ok) {
                            leafBurst(clientX, clientY, 40);
                            router.refresh();
                          }
                        });
                      }}
                    >
                      {allAdded ? <><Check /> All in your tasks</> : <><ListPlus /> Add all to tasks</>}
                    </Button>
                  </div>
                  <div className="space-y-2.5">
                    {plan.posts.map((post, i) => (
                      <PostCard key={i} post={post} index={i} assetId={selected.id} defaultOpen={i === 0} />
                    ))}
                  </div>

                  {plan.avoid.length > 0 && (
                    <div className="mt-6">
                      <h3 className="section-label mb-2">Skip these</h3>
                      <ul className="text-muted-foreground space-y-1 text-[0.8125rem]">
                        {plan.avoid.map((a) => (<li key={a}>{a}</li>))}
                      </ul>
                    </div>
                  )}
                  {plan.assumptions.length > 0 && <p className="text-muted-foreground mt-4 text-xs">Assumes: {plan.assumptions.join("; ")}</p>}
                  <ConfirmDialog
                    open={confirm}
                    onOpenChange={setConfirm}
                    title="Delete this content plan?"
                    body="The plan will be removed. Tasks you've already created from it stay in place."
                    onConfirm={async () => {
                      const { ok } = await toastAction(deleteAsset(selected.id));
                      if (ok) {
                        router.push("/app/content");
                        router.refresh();
                      }
                    }}
                  />
                </>
              ) : (
                run.status !== "error" && (
                  <EmptyState icon={Clapperboard} title="Never wonder what to post again" body="Answer a few questions and get your week: what to post, whose point of view to use, what to film or design, and the exact words to write." className="min-h-96 justify-center" />
                )
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}

const TABS = [
  { id: "structure", label: "Structure", icon: Clapperboard },
  { id: "visuals", label: "Visuals & POV", icon: Camera },
  { id: "writing", label: "Writing", icon: PenLine },
  { id: "todo", label: "To-do", icon: ListChecks },
] as const;

function PostCard({ post, index, assetId, defaultOpen }: { post: Post; index: number; assetId: string; defaultOpen: boolean }) {
  const [open, setOpen] = useState(defaultOpen);
  const [tab, setTab] = useState<(typeof TABS)[number]["id"]>("structure");
  const [added, setAdded] = useState(Boolean(post.task_id));
  const [pending, start] = useTransition();
  const router = useRouter();

  return (
    <motion.article layout="position" className="panel overflow-hidden">
      <button onClick={() => setOpen((o) => !o)} aria-expanded={open} className="hover:bg-muted/40 flex w-full items-start gap-3 p-4 text-left transition-colors">
        <span className="bg-secondary flex w-14 shrink-0 flex-col items-center rounded-lg py-1.5 font-mono">
          <span className="text-[0.625rem] uppercase">{post.day.slice(0, 3)}</span>
        </span>
        <span className="min-w-0 flex-1">
          <span className="text-muted-foreground block font-mono text-[0.6875rem]">{post.platform} · {post.format} · {post.pillar}</span>
          <span className="mt-0.5 block text-sm leading-snug font-medium">{post.idea}</span>
        </span>
        {added && <span className="bg-forest-soft text-forest-ink flex shrink-0 items-center gap-1 rounded-md px-1.5 py-0.5 text-[0.6875rem]"><Check className="size-3" /> In tasks</span>}
        <motion.span animate={{ rotate: open ? 180 : 0 }} className="text-muted-foreground mt-0.5"><ChevronDown className="size-4" /></motion.span>
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
            <div className="border-t px-4 py-3">
              <p className="section-label">Open with</p>
              <div className="mt-1 flex items-start justify-between gap-3">
                <p className="font-display text-lg leading-snug font-semibold tracking-tight">&ldquo;{post.hook}&rdquo;</p>
                <CopyButton text={post.hook} label="" className="mt-1.5" />
              </div>
              <p className="text-muted-foreground mt-1.5 text-xs leading-relaxed">Why this works: {post.why_this_works}</p>
            </div>

            <div className="flex gap-0.5 overflow-x-auto border-t px-2 pt-2 [scrollbar-width:none]" role="tablist">
              {TABS.map((t) => (
                <button key={t.id} role="tab" aria-selected={tab === t.id} onClick={() => setTab(t.id)} className={cn("relative flex items-center gap-1.5 rounded-t-lg px-3 py-2 text-xs whitespace-nowrap transition-colors", tab === t.id ? "text-foreground" : "text-muted-foreground hover:text-foreground")}>
                  <t.icon className="size-3.5" />
                  {t.label}
                  {tab === t.id && <motion.span layoutId={`post-tab-${index}`} className="bg-primary absolute inset-x-2 bottom-0 h-0.5 rounded-full" />}
                </button>
              ))}
            </div>

            <div className="border-t p-4">
              {tab === "structure" && (
                <ol className="flex gap-2.5 overflow-x-auto pb-1">
                  {post.structure.map((frame, i) => (
                    <motion.li key={i} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05 }} className="bg-muted flex w-52 shrink-0 flex-col rounded-xl border p-3">
                      <span className="text-primary font-mono text-[0.625rem] uppercase">{frame.label}</span>
                      <p className="mt-1.5 text-xs"><span className="text-muted-foreground">Show: </span>{frame.show}</p>
                      <p className="mt-1.5 text-[0.8125rem] leading-snug font-medium">{frame.say}</p>
                    </motion.li>
                  ))}
                </ol>
              )}
              {tab === "visuals" && (
                <dl className="grid gap-3 text-[0.8125rem] sm:grid-cols-2">
                  <Detail label="Point of view" icon={Users}>{post.pov.perspective}</Detail>
                  <Detail label="How to film or shoot it" icon={Camera}>{post.pov.how_to_do_it}</Detail>
                  <Detail label="What to shoot or design">{post.visuals.image_direction}</Detail>
                  <Detail label="Framing">{post.visuals.framing}</Detail>
                  <Detail label="Style">{post.visuals.style}</Detail>
                  <Detail label="Avoid">{post.visuals.avoid}</Detail>
                </dl>
              )}
              {tab === "writing" && (
                <div>
                  <div className="flex items-center justify-between gap-3">
                    <p className="section-label">Caption, ready to paste</p>
                    <CopyButton text={post.writing.caption} />
                  </div>
                  <p className="prose-output bg-muted mt-2 rounded-xl border p-3">{post.writing.caption}</p>
                  <dl className="mt-3 grid gap-3 text-[0.8125rem] sm:grid-cols-2">
                    <Detail label="Tone">{post.writing.tone_notes}</Detail>
                    <Detail label="Ask people to" icon={Target}>{post.call_to_action}</Detail>
                  </dl>
                  {post.hashtags.length > 0 && <p className="text-muted-foreground mt-3 font-mono text-xs">{post.hashtags.join(" ")}</p>}
                </div>
              )}
              {tab === "todo" && (
                <div>
                  <ol className="space-y-1.5 text-[0.8125rem]">
                    {post.checklist.map((c, i) => (
                      <li key={c} className="flex gap-2"><span className="text-primary font-mono text-xs">{i + 1}.</span>{c}</li>
                    ))}
                  </ol>
                  <p className="text-muted-foreground mt-3 text-xs">How you&apos;ll know it worked: {post.how_to_measure}</p>
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-3 border-t px-4 py-2.5">
              <span className="text-muted-foreground inline-flex items-center gap-1 text-xs"><Clock className="size-3" /> {post.time_needed}</span>
              <div className="ml-auto">
                {added ? (
                  <Link href="/app/tasks" className="text-primary inline-flex items-center gap-1.5 text-xs font-medium"><Check className="size-3.5" /> In your tasks</Link>
                ) : (
                  <Button
                    size="sm"
                    disabled={pending}
                    onClick={(e) => {
                      const { clientX, clientY } = e;
                      start(async () => {
                        const { ok } = await toastAction(addPostsToTasks(assetId, [index]), "Added to your tasks");
                        if (ok) {
                          setAdded(true);
                          leafBurst(clientX, clientY);
                          router.refresh();
                        }
                      });
                    }}
                  >
                    <ListPlus /> {pending ? "Adding…" : "Add to tasks"}
                  </Button>
                )}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.article>
  );
}

function Detail({ label, icon: Icon, children }: { label: string; icon?: React.ComponentType<{ className?: string }>; children: React.ReactNode }) {
  return (
    <div>
      <dt className="text-muted-foreground flex items-center gap-1 text-xs">{Icon && <Icon className="size-3" />}{label}</dt>
      <dd className="mt-0.5 leading-relaxed">{children}</dd>
    </div>
  );
}
