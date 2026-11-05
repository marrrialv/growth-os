"use client";

import { motion } from "motion/react";
import { Check, CheckCircle2, CircleDashed, Download, FileUp, Trash2, UserMinus } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { toast } from "sonner";
import { AppSelect } from "@/components/ui/app-select";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { devSetPlan, openBillingPortal, startCheckout } from "@/lib/actions/billing";
import { changePassword, deleteAccount, updatePreferences, updateProfile } from "@/lib/actions/settings";
import { changeMemberRole, createInvite, revokeInvite } from "@/lib/actions/team";
import { deleteWorkspace, removeMember, renameWorkspace, updateBusiness } from "@/lib/actions/workspace";
import { useWorkflow } from "@/lib/ai/client";
import { PLANS, PLAN_ORDER, type PlanId } from "@/lib/billing/plans";
import { BUSINESS_MODELS, CHALLENGES, MODEL_QUESTIONS, STAGES, type BusinessModel, type BusinessProfile } from "@/lib/domain";
import { ACCEPTED_EXTENSIONS } from "@/lib/uploads";
import { cn, formatDate } from "@/lib/utils";
import { TimeAgo, ConfirmDialog, CopyButton, Field, toastAction } from "./primitives";

export type Member = { user_id: string; role: string; email: string; full_name: string };
export type FileRow = { id: string; name: string; size_bytes: number; created_at: string };
export type GenerationRow = { id: string; workflow: string; model: string; status: string; is_fallback: boolean; input_tokens: number; output_tokens: number; created_at: string };
export type Prefs = { emailAuditReady?: boolean; inAppNotifications?: boolean; startPage?: string };

function Section({ title, description, children }: { title: string; description?: string; children: React.ReactNode }) {
  return (
    <section className="panel p-5">
      <h2 className="text-sm font-medium">{title}</h2>
      {description && <p className="text-muted-foreground mt-0.5 text-[0.8125rem] leading-relaxed">{description}</p>}
      <div className="mt-4">{children}</div>
    </section>
  );
}

export function ProfileTab({ name, email }: { name: string; email: string }) {
  const router = useRouter();
  const [value, setValue] = useState(name);
  const [pending, start] = useTransition();
  return (
    <Section title="Your profile">
      <form className="max-w-md space-y-3" onSubmit={(e) => { e.preventDefault(); start(async () => { const { ok } = await toastAction(updateProfile({ full_name: value }), "Profile saved"); if (ok) router.refresh(); }); }}>
        <Field label="Name" htmlFor="profile-name"><Input id="profile-name" value={value} onChange={(e) => setValue(e.target.value)} required /></Field>
        <Field label="Email" htmlFor="profile-email" hint="Your email is your login."><Input id="profile-email" value={email} disabled /></Field>
        <Button type="submit" disabled={pending}>{pending ? "Saving…" : "Save"}</Button>
      </form>
    </Section>
  );
}

export function BusinessTab({ business, files }: { business: BusinessProfile; files: FileRow[] }) {
  const router = useRouter();
  const [form, setForm] = useState({
    name: business.name,
    website_url: business.website_url ?? "",
    business_model: business.business_model,
    description: business.description,
    products: business.products,
    target_audience: business.target_audience,
    main_goal: business.main_goal,
    stage: business.stage as string,
    marketing_experience: business.marketing_experience,
    challenges: business.challenges,
    performance_notes: business.performance_notes,
    model_answers: business.model_answers ?? {},
    positioning: business.positioning,
  });
  const set = <K extends keyof typeof form>(key: K, value: (typeof form)[K]) => setForm((f) => ({ ...f, [key]: value }));
  const [pending, start] = useTransition();
  const summary = useWorkflow("business_summary");
  return (
    <div className="space-y-5">
      <Section title="Business profile" description="Every AI module uses this, so you never have to explain your business twice.">
        <form className="space-y-3.5" onSubmit={(e) => { e.preventDefault(); start(async () => { const { ok } = await toastAction(updateBusiness(form), "Business profile saved"); if (ok) router.refresh(); }); }}>
          <div className="grid gap-3.5 sm:grid-cols-2">
            <Field label="Business name" htmlFor="b-name"><Input id="b-name" value={form.name} onChange={(e) => set("name", e.target.value)} required /></Field>
            <Field label="Website" htmlFor="b-web"><Input id="b-web" value={form.website_url} onChange={(e) => set("website_url", e.target.value)} placeholder="yourbusiness.com" /></Field>
            <Field label="Business model" htmlFor="b-model"><AppSelect id="b-model" value={form.business_model} onChange={(v) => set("business_model", v as BusinessModel)} options={BUSINESS_MODELS.map((m) => ({ value: m.id, label: m.label }))} /></Field>
            <Field label="Stage" htmlFor="b-stage"><AppSelect id="b-stage" value={form.stage} onChange={(v) => set("stage", v)} options={STAGES.map((s) => ({ value: s.id, label: s.label }))} /></Field>
          </div>
          <Field label="Marketing experience" htmlFor="b-exp" hint="New to marketing? Every module will use plain language and give exact steps.">
            <AppSelect id="b-exp" value={form.marketing_experience} onChange={(v) => set("marketing_experience", v as "beginner" | "experienced")} options={[{ value: "beginner", label: "I'm new to this" }, { value: "experienced", label: "I've done marketing before" }]} />
          </Field>
          <Field label="What the business does" htmlFor="b-desc"><Textarea id="b-desc" rows={3} value={form.description} onChange={(e) => set("description", e.target.value)} /></Field>
          <Field label="Products or services" htmlFor="b-prod"><Textarea id="b-prod" rows={2} value={form.products} onChange={(e) => set("products", e.target.value)} /></Field>
          <div className="grid gap-3.5 sm:grid-cols-2">
            <Field label="Target audience" htmlFor="b-aud"><Input id="b-aud" value={form.target_audience} onChange={(e) => set("target_audience", e.target.value)} /></Field>
            <Field label="Main goal" htmlFor="b-goal"><Input id="b-goal" value={form.main_goal} onChange={(e) => set("main_goal", e.target.value)} /></Field>
          </div>
          <Field label="Positioning" htmlFor="b-pos" hint="How you describe your place in the market, if you have this worked out."><Textarea id="b-pos" rows={2} value={form.positioning} onChange={(e) => set("positioning", e.target.value)} /></Field>
          <fieldset>
            <legend className="text-[0.8125rem] font-medium">Main challenges</legend>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {CHALLENGES.map((c) => {
                const on = form.challenges.includes(c);
                return (
                  <button type="button" key={c} aria-pressed={on} onClick={() => set("challenges", on ? form.challenges.filter((x) => x !== c) : [...form.challenges, c])} className={cn("inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[0.8125rem] transition-colors", on ? "border-primary bg-forest-soft" : "hover:border-input")}>
                    {on && <Check className="size-3" />}{c}
                  </button>
                );
              })}
            </div>
          </fieldset>
          <div className="grid gap-3.5 sm:grid-cols-2">
            {MODEL_QUESTIONS[form.business_model].map((q) => (
              <Field key={q.key} label={q.label} htmlFor={`b-${q.key}`}>
                <Input id={`b-${q.key}`} placeholder={q.placeholder} value={form.model_answers[q.key] ?? ""} onChange={(e) => set("model_answers", { ...form.model_answers, [q.key]: e.target.value })} />
              </Field>
            ))}
          </div>
          <Field label="Revenue or performance notes" htmlFor="b-perf"><Input id="b-perf" value={form.performance_notes} onChange={(e) => set("performance_notes", e.target.value)} /></Field>
          <div className="flex flex-wrap items-center gap-2">
            <Button type="submit" disabled={pending}>{pending ? "Saving…" : "Save changes"}</Button>
            <Button type="button" variant="outline" disabled={summary.status === "running"} onClick={async () => { const r = await summary.run({}); if (r) { toast.success("Summary updated"); router.refresh(); } }}>
              {summary.status === "running" ? "Updating…" : "Refresh AI summary"}
            </Button>
          </div>
          {summary.status === "error" && <p className="text-destructive text-[0.8125rem]">{summary.error}</p>}
        </form>
      </Section>
      {business.ai_summary && (
        <Section title="What Growth OS understands">
          {business.ai_summary.is_fallback && <p className="bg-amber-soft text-amber-ink mb-3 rounded-lg px-3 py-2 text-xs">Built from your profile without an AI provider.</p>}
          <p className="prose-output">{business.ai_summary.summary}</p>
          {business.ai_summary.known_gaps?.length > 0 && <p className="text-muted-foreground mt-2 text-xs">Still unknown: {business.ai_summary.known_gaps.join(", ")}</p>}
        </Section>
      )}
      <FilesSection files={files} />
    </div>
  );
}

function FilesSection({ files }: { files: FileRow[] }) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [remove, setRemove] = useState<FileRow | null>(null);

  const upload = async (file: File) => {
    setUploading(true);
    const form = new FormData();
    form.append("file", file);
    const response = await fetch("/api/files", { method: "POST", body: form }).catch(() => null);
    const body = await response?.json().catch(() => null);
    setUploading(false);
    if (response?.ok) {
      toast.success("File uploaded");
      router.refresh();
    } else toast.error(body?.error ?? "The upload failed.");
    if (input.current) input.current.value = "";
  };

  return (
    <Section title="Documents" description="Text files (TXT, MD, CSV) add to your business context, such as customer feedback or an existing strategy. PDFs and images are stored for reference. Up to 10 MB each.">
      <input ref={input} type="file" accept={ACCEPTED_EXTENSIONS} className="hidden" aria-label="Choose a file" onChange={(e) => { const f = e.target.files?.[0]; if (f) void upload(f); }} />
      <Button variant="outline" onClick={() => input.current?.click()} disabled={uploading}><FileUp /> {uploading ? "Uploading…" : "Upload a file"}</Button>
      {files.length > 0 && (
        <ul className="mt-3 divide-y rounded-lg border">
          {files.map((f) => (
            <li key={f.id} className="flex items-center gap-3 px-3 py-2 text-[0.8125rem]">
              <span className="min-w-0 flex-1 truncate">{f.name}</span>
              <span className="text-muted-foreground shrink-0 text-xs">{(f.size_bytes / 1024).toFixed(0)} KB · <TimeAgo date={f.created_at} /></span>
              <a href={`/api/files/${f.id}`} className="text-muted-foreground hover:text-foreground" aria-label={`Download ${f.name}`}><Download className="size-3.5" /></a>
              <button onClick={() => setRemove(f)} className="text-muted-foreground hover:text-destructive" aria-label={`Delete ${f.name}`}><Trash2 className="size-3.5" /></button>
            </li>
          ))}
        </ul>
      )}
      <ConfirmDialog
        open={Boolean(remove)}
        onOpenChange={(open) => !open && setRemove(null)}
        title={`Delete ${remove?.name}?`}
        body="It will no longer be used as context."
        onConfirm={async () => {
          const response = await fetch(`/api/files/${remove!.id}`, { method: "DELETE" }).catch(() => null);
          if (response?.ok) router.refresh();
          else toast.error("We couldn't delete that file.");
        }}
      />
    </Section>
  );
}

export type InviteRow = { id: string; email: string; role: string; expires_at: string };

const ROLE_OPTIONS = [
  { value: "admin", label: "Admin" },
  { value: "manager", label: "Manager" },
  { value: "member", label: "Member" },
  { value: "viewer", label: "Viewer" },
];
const ROLE_HELP = "Admins manage people, billing and integrations. Managers also approve content and run automations. Members create and edit. Viewers can only look.";

export function WorkspaceTab({ name, role, members, invites, seatLimit, currentUserId, emailOn }: { name: string; role: string; members: Member[]; invites: InviteRow[]; seatLimit: number; currentUserId: string; emailOn: boolean }) {
  const router = useRouter();
  const [value, setValue] = useState(name);
  const [email, setEmail] = useState("");
  const [memberRole, setMemberRole] = useState("member");
  const [confirm, setConfirm] = useState(false);
  const [link, setLink] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const manages = role === "owner" || role === "admin";
  return (
    <div className="space-y-5">
      <Section title="Workspace name">
        <form className="flex max-w-md gap-2" onSubmit={(e) => { e.preventDefault(); start(async () => { const { ok } = await toastAction(renameWorkspace(value), "Workspace renamed"); if (ok) router.refresh(); }); }}>
          <Input aria-label="Workspace name" value={value} onChange={(e) => setValue(e.target.value)} disabled={!manages} required />
          <Button type="submit" disabled={pending || !manages}>Save</Button>
        </form>
      </Section>
      <Section title={`People (${members.length + invites.length} of ${seatLimit})`} description={ROLE_HELP}>
        <ul className="divide-y rounded-lg border">
          {members.map((m) => (
            <li key={m.user_id} className="flex items-center gap-3 px-3 py-2 text-[0.8125rem]">
              <span className="min-w-0 flex-1 truncate">{m.full_name || m.email}{m.full_name && <span className="text-muted-foreground ml-1.5 text-xs">{m.email}</span>}</span>
              {manages && m.role !== "owner" && m.user_id !== currentUserId ? (
                <div className="w-28"><AppSelect aria-label={`Role for ${m.email}`} value={m.role} options={ROLE_OPTIONS} onChange={(next) => start(async () => { const { ok } = await toastAction(changeMemberRole(m.user_id, next), "Role changed"); if (ok) router.refresh(); })} /></div>
              ) : (
                <span className="text-muted-foreground text-xs capitalize">{m.role}</span>
              )}
              {m.role !== "owner" && (manages || m.user_id === currentUserId) && (
                <button aria-label={m.user_id === currentUserId ? "Leave workspace" : `Remove ${m.email}`} className="text-muted-foreground hover:text-destructive" onClick={() => start(async () => { const { ok } = await toastAction(removeMember(m.user_id), m.user_id === currentUserId ? "You left the workspace" : "Member removed"); if (ok) { if (m.user_id === currentUserId) router.push("/app"); router.refresh(); } })}><UserMinus className="size-3.5" /></button>
              )}
            </li>
          ))}
          {invites.map((invite) => (
            <li key={invite.id} className="flex items-center gap-3 px-3 py-2 text-[0.8125rem]">
              <span className="min-w-0 flex-1 truncate">{invite.email}<span className="bg-amber-soft text-amber-ink ml-2 rounded px-1 text-[0.625rem]">Invited</span></span>
              <span className="text-muted-foreground text-xs capitalize">{invite.role}</span>
              {manages && <button aria-label={`Cancel invitation for ${invite.email}`} className="text-muted-foreground hover:text-destructive" onClick={() => start(async () => { const { ok } = await toastAction(revokeInvite(invite.id), "Invitation cancelled"); if (ok) router.refresh(); })}><UserMinus className="size-3.5" /></button>}
            </li>
          ))}
        </ul>
        {manages && (
          <form className="mt-3 flex flex-wrap gap-2" onSubmit={(e) => { e.preventDefault(); start(async () => { const { ok, data } = await toastAction(createInvite(email, memberRole), "Invitation created"); if (ok && data) { setEmail(""); setLink(data.link); router.refresh(); } }); }}>
            <Input aria-label="Email address" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="teammate@company.com" className="min-w-52 flex-1" required />
            <div className="w-28"><AppSelect aria-label="Role" value={memberRole} onChange={setMemberRole} options={ROLE_OPTIONS} /></div>
            <Button type="submit" variant="outline" disabled={pending}>Invite</Button>
          </form>
        )}
        {link && (
          <div className="bg-muted/60 mt-3 rounded-lg px-3 py-2 text-xs leading-relaxed">
            <p>Share this link. It works once, for that email, for 7 days. {emailOn ? "We also emailed it." : "Email isn't configured on this server, so send it yourself."}</p>
            <p className="mt-1 flex items-center gap-2"><code className="min-w-0 flex-1 truncate">{link}</code><CopyButton text={link} /></p>
          </div>
        )}
      </Section>
      {role === "owner" && (
        <Section title="Delete workspace" description="Permanently removes this workspace and everything in it, including audits, plans, tasks and metrics.">
          <Button variant="destructive" onClick={() => setConfirm(true)}>Delete workspace</Button>
          <ConfirmDialog
            open={confirm}
            onOpenChange={setConfirm}
            title={`Delete ${name}?`}
            body="This can't be undone. All data in this workspace will be permanently deleted."
            confirmLabel="Delete workspace"
            onConfirm={async () => {
              const { ok, data } = await toastAction(deleteWorkspace());
              if (ok) window.location.href = data?.remaining ? "/app" : "/onboarding";
            }}
          />
        </Section>
      )}
    </div>
  );
}

export function SubscriptionTab({
  plan,
  status,
  periodEnd,
  cancelAtPeriodEnd,
  hasCustomer,
  stripeConfigured,
  canManage,
  isProduction,
  stripePrices,
  invoices,
  trialEndsAt,
  paymentFailed,
}: {
  invoices: { id: string; date: string; amount: string; status: string; url: string | null }[];
  trialEndsAt: string | null;
  paymentFailed: boolean;
  plan: PlanId;
  status: string;
  periodEnd: string | null;
  cancelAtPeriodEnd: boolean;
  hasCustomer: boolean;
  stripeConfigured: boolean;
  canManage: boolean;
  isProduction: boolean;
  stripePrices: Record<PlanId, boolean>;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const devMode = !stripeConfigured && !isProduction;

  const choose = (id: PlanId) =>
    start(async () => {
      if (devMode) {
        const { ok } = await toastAction(devSetPlan(id), `Switched to ${PLANS[id].name} (development mode, no charge)`);
        if (ok) router.refresh();
        return;
      }
      if (id === "free" || hasCustomer) {
        const result = await openBillingPortal();
        if (result.ok) window.location.href = result.data.url;
        else toast.error(result.error);
        return;
      }
      const result = await startCheckout(id);
      if (result.ok) window.location.href = result.data.url;
      else toast.error(result.error);
    });

  return (
    <div className="space-y-5">
      {devMode && (
        <p className="bg-amber-soft text-amber-ink rounded-lg px-3.5 py-2.5 text-[0.8125rem] leading-snug" role="note">
          <strong className="font-medium">Development mode.</strong> Stripe isn&apos;t configured, so plan changes apply instantly and nothing is charged. Use this to try gated features.
        </p>
      )}
      {!devMode && !stripeConfigured && (
        <p className="bg-amber-soft text-amber-ink rounded-lg px-3.5 py-2.5 text-[0.8125rem]" role="note">Billing isn&apos;t configured on this server yet.</p>
      )}
      <Section title={`You're on ${PLANS[plan].name}`}>
        <p className="text-muted-foreground text-[0.8125rem]">
          Status: {status}
          {periodEnd ? `. ${cancelAtPeriodEnd ? "Ends" : "Renews"} ${formatDate(periodEnd)}.` : "."}
          {status === "trialing" && trialEndsAt ? ` Your free trial ends ${formatDate(trialEndsAt)}.` : ""}
        </p>
        {paymentFailed && <p className="bg-clay-soft text-clay-ink mt-3 rounded-lg px-3 py-2 text-[0.8125rem]" role="alert">Your last payment failed. Stripe will retry it, but please update your card under Manage billing to keep your plan.</p>}
        {stripeConfigured && hasCustomer && canManage && (
          <Button variant="outline" size="sm" className="mt-3" disabled={pending} onClick={() => choose("free")}>Manage billing</Button>
        )}
      </Section>
      <div className="grid gap-px overflow-hidden rounded-xl border bg-border sm:grid-cols-2 xl:grid-cols-4">
        {PLAN_ORDER.map((id) => {
          const p = PLANS[id];
          const current = id === plan;
          const available = devMode || (stripeConfigured && (id === "free" ? hasCustomer : stripePrices[id] || hasCustomer));
          return (
            <div key={id} className={cn("flex flex-col p-5", current ? "bg-forest-soft/60" : "bg-card")}>
              <p className="text-sm font-medium">{p.name}</p>
              <p className="display mt-3 text-[2rem]">${p.monthlyPrice}<span className="text-muted-foreground ml-1 font-sans text-xs tracking-normal">/ mo</span></p>
              <ul className="mt-4 flex-1 space-y-1.5 text-xs">
                {p.highlights.map((h) => (
                  <li key={h} className="flex gap-1.5"><Check className="text-primary mt-0.5 size-3 shrink-0" />{h}</li>
                ))}
              </ul>
              <Button className="mt-5" variant={current ? "secondary" : "outline"} size="sm" disabled={current || pending || !canManage || !available} onClick={() => choose(id)}>
                {current ? "Current plan" : `Switch to ${p.name}`}
              </Button>
            </div>
          );
        })}
      </div>
      {invoices.length > 0 && (
        <Section title="Invoices">
          <ul className="divide-y">
            {invoices.map((inv) => (
              <li key={inv.id} className="flex items-center gap-3 py-2 text-[0.8125rem]">
                <span className="flex-1">{formatDate(inv.date)}</span>
                <span className="text-muted-foreground text-xs capitalize">{inv.status}</span>
                <span className="tabular-nums">{inv.amount}</span>
                {inv.url && <a href={inv.url} target="_blank" rel="noreferrer noopener" className="text-muted-foreground hover:text-foreground" aria-label={`Open invoice from ${formatDate(inv.date)}`}><Download className="size-3.5" /></a>}
              </li>
            ))}
          </ul>
        </Section>
      )}
      <p className="text-muted-foreground text-xs">Prices shown are initial placeholders, configured in one file. Cancel anytime under Manage billing: you keep your plan until the end of the period, then move to Free. Your data stays.</p>
    </div>
  );
}

const WORKFLOW_LABELS: Record<string, string> = {
  business_summary: "Business summary",
  website_audit: "Website audit",
  marketing_generate: "Marketing generation",
  strategist_chat: "Growth Strategist",
  pricing_advisor: "Pricing advisor",
  retention_optimizer: "Onboarding & retention",
  conversion_studio: "Conversion Studio",
  competitor_analyze: "Competitor analysis",
  competitor_compare: "Competitor comparison",
  growth_plan: "Growth plan",
  analytics_summary: "Performance summary",
};

export function UsageTab({
  credits,
  allowance,
  audits,
  auditAllowance,
  byWorkflow,
  generations,
  aiConfigured,
  costUsd,
  showCost,
}: {
  costUsd: number;
  showCost: boolean;
  credits: number;
  allowance: number;
  audits: number;
  auditAllowance: number;
  byWorkflow: { workflow: string; credits: number; runs: number }[];
  generations: GenerationRow[];
  aiConfigured: boolean;
}) {
  const pct = Math.min(100, (credits / allowance) * 100);
  return (
    <div className="space-y-5">
      {!aiConfigured && (
        <p className="bg-amber-soft text-amber-ink rounded-lg px-3.5 py-2.5 text-[0.8125rem]" role="note">
          No ANTHROPIC_API_KEY is configured. Workflows return labeled previews and use no credits.
        </p>
      )}
      <Section title="This month">
        <div className="grid gap-5 sm:grid-cols-2">
          <div>
            <div className="flex items-baseline justify-between text-[0.8125rem]">
              <span>AI credits</span>
              <span className="text-muted-foreground text-xs tabular-nums">{credits} of {allowance}</span>
            </div>
            <div className="bg-secondary mt-2 h-1.5 overflow-hidden rounded-full"><motion.div className={cn("h-full rounded-full", pct > 85 ? "bg-destructive" : "bg-primary")} initial={{ width: 0 }} animate={{ width: `${pct}%` }} /></div>
          </div>
          <div>
            <div className="flex items-baseline justify-between text-[0.8125rem]">
              <span>Website audits</span>
              <span className="text-muted-foreground text-xs tabular-nums">{audits} of {auditAllowance}</span>
            </div>
            <div className="bg-secondary mt-2 h-1.5 overflow-hidden rounded-full"><motion.div className="bg-primary h-full rounded-full" initial={{ width: 0 }} animate={{ width: `${Math.min(100, (audits / auditAllowance) * 100)}%` }} /></div>
          </div>
        </div>
        <p className="text-muted-foreground mt-3 text-xs">Allowances reset on the first of each month. Failed runs use no credits.{showCost ? ` AI cost so far this month: about $${costUsd.toFixed(2)}.` : ""}</p>
      </Section>
      <Section title="By workflow">
        {byWorkflow.length === 0 ? (
          <p className="text-muted-foreground text-[0.8125rem]">No AI work this month yet.</p>
        ) : (
          <table className="w-full text-[0.8125rem]">
            <thead><tr className="text-muted-foreground border-b text-left text-xs"><th className="pb-2 font-normal" scope="col">Workflow</th><th className="pb-2 font-normal" scope="col">Runs</th><th className="pb-2 font-normal" scope="col">Credits</th></tr></thead>
            <tbody className="divide-y">
              {byWorkflow.map((row) => (
                <tr key={row.workflow}><td className="py-2">{WORKFLOW_LABELS[row.workflow] ?? row.workflow}</td><td className="py-2 tabular-nums">{row.runs}</td><td className="py-2 tabular-nums">{row.credits}</td></tr>
              ))}
            </tbody>
          </table>
        )}
      </Section>
      <Section title="Recent activity">
        {generations.length === 0 ? (
          <p className="text-muted-foreground text-[0.8125rem]">Nothing yet.</p>
        ) : (
          <ul className="divide-y">
            {generations.map((g) => (
              <li key={g.id} className="flex flex-wrap items-center gap-x-3 gap-y-0.5 py-2 text-[0.8125rem]">
                <span className="min-w-0 flex-1">{WORKFLOW_LABELS[g.workflow] ?? g.workflow}</span>
                {g.is_fallback && <span className="bg-amber-soft text-amber-ink rounded-md px-1.5 py-0.5 text-[0.6875rem]">Preview</span>}
                {g.status === "failed" && <span className="bg-clay-soft text-clay-ink rounded-md px-1.5 py-0.5 text-[0.6875rem]">Failed</span>}
                {!g.is_fallback && g.status === "succeeded" && <span className="text-muted-foreground text-xs tabular-nums">{(g.input_tokens + g.output_tokens).toLocaleString()} tokens</span>}
                <span className="text-muted-foreground text-xs"><TimeAgo date={g.created_at} /></span>
              </li>
            ))}
          </ul>
        )}
      </Section>
    </div>
  );
}

function SwitchRow({ label, hint, checked, onChange }: { label: string; hint: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex items-start justify-between gap-6 py-3">
      <span>
        <span className="block text-[0.8125rem] font-medium">{label}</span>
        <span className="text-muted-foreground block text-xs">{hint}</span>
      </span>
      <Switch checked={checked} onCheckedChange={onChange} />
    </label>
  );
}

export function NotificationsTab({ prefs, emailConfigured }: { prefs: Prefs; emailConfigured: boolean }) {
  const router = useRouter();
  const [state, setState] = useState({ inApp: prefs.inAppNotifications !== false, email: prefs.emailAuditReady !== false });
  const save = async (next: typeof state) => {
    setState(next);
    const { ok } = await toastAction(updatePreferences({ inAppNotifications: next.inApp, emailAuditReady: next.email }));
    if (ok) router.refresh();
  };
  return (
    <Section title="Notifications">
      <div className="divide-y">
        <SwitchRow label="In-app notifications" hint="Show finished audits, plans and analyses in the bell menu." checked={state.inApp} onChange={(v) => void save({ ...state, inApp: v })} />
        <SwitchRow label="Email me when an audit is ready" hint={emailConfigured ? "Sent to your account email." : "Email isn't configured on this server yet (RESEND_API_KEY)."} checked={state.email} onChange={(v) => void save({ ...state, email: v })} />
      </div>
    </Section>
  );
}

export function IntegrationsTab({ services }: { services: { name: string; on: boolean; note: string }[] }) {
  return (
    <div className="space-y-5">
      <Section title="Data integrations" description="Connect Stripe, Google Analytics, Search Console and Shopify from the Integrations page.">
        <Link href="/app/integrations" className="text-[0.8125rem] font-medium underline underline-offset-2">Open Integrations</Link>
      </Section>
      <Section title="Platform services" description="What this deployment has configured. Set through environment variables.">
        <ul className="grid gap-2 sm:grid-cols-2">
          {services.map((s) => (
            <li key={s.name} className="flex items-start gap-2 text-[0.8125rem]">
              {s.on ? <CheckCircle2 className="text-primary mt-0.5 size-3.5 shrink-0" /> : <CircleDashed className="text-muted-foreground mt-0.5 size-3.5 shrink-0" />}
              <span><span className="font-medium">{s.name}</span><span className="text-muted-foreground block text-xs">{s.note}</span></span>
            </li>
          ))}
        </ul>
      </Section>
    </div>
  );
}

export function AccountTab({ email, prefs }: { email: string; prefs: Prefs }) {
  const [password, setPassword] = useState("");
  const [start, setStart] = useState(prefs.startPage ?? "/app");
  const [confirmation, setConfirmation] = useState("");
  const [pending, begin] = useTransition();
  return (
    <div className="space-y-5">
      <Section title="Preferences">
        <div className="max-w-xs">
          <Field label="Open after logging in" htmlFor="start-page">
            <AppSelect
              id="start-page"
              value={start}
              onChange={(v) => { setStart(v); void toastAction(updatePreferences({ startPage: v }), "Saved"); }}
              options={[{ value: "/app", label: "Overview" }, { value: "/app/tasks", label: "Projects & Tasks" }, { value: "/app/planner", label: "Growth Planner" }, { value: "/app/strategist", label: "Growth Strategist" }]}
            />
          </Field>
        </div>
      </Section>
      <Section title="Change password">
        <form className="flex max-w-md gap-2" onSubmit={(e) => { e.preventDefault(); begin(async () => { const { ok } = await toastAction(changePassword(password), "Password changed"); if (ok) setPassword(""); }); }}>
          <Input aria-label="New password" type="password" minLength={8} autoComplete="new-password" placeholder="New password" value={password} onChange={(e) => setPassword(e.target.value)} required />
          <Button type="submit" variant="outline" disabled={pending}>Change</Button>
        </form>
      </Section>
      <Section title="Delete account" description="Permanently deletes your account and every workspace you own. This can't be undone.">
        <form className="flex max-w-md gap-2" onSubmit={(e) => { e.preventDefault(); begin(async () => { const result = await deleteAccount(confirmation); if (!result.ok) toast.error(result.error); }); }}>
          <Input aria-label="Type your email to confirm" value={confirmation} onChange={(e) => setConfirmation(e.target.value)} placeholder={`Type ${email} to confirm`} />
          <Button type="submit" variant="destructive" disabled={pending || confirmation.trim().toLowerCase() !== email.toLowerCase()}>Delete</Button>
        </form>
      </Section>
    </div>
  );
}
