"use client";

import { ArrowRight, Check, Megaphone, Plus, Trash2, Wand2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { AppSelect } from "@/components/ui/app-select";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { createCampaign, deleteCampaign, updateCampaign } from "@/lib/actions/library";
import { setAssetApproval } from "@/lib/actions/platform";
import { ASSET_TYPES } from "@/lib/ai/catalog";
import { useWorkflow } from "@/lib/ai/client";
import type { Campaign, GeneratedAsset, Persona } from "@/lib/domain";
import { CampaignCarousels, type CampaignCarousel } from "./creative/campaign-carousels";
import { cn, formatDate, formatMetric } from "@/lib/utils";
import { Comments } from "./comments";
import { ConfirmDialog, EmptyState, ErrorNote, Field, TimeAgo, WorkflowProgress, toastAction } from "./primitives";

const CHANNELS = ["Instagram", "TikTok", "Facebook", "LinkedIn", "X", "YouTube", "Email", "Google Ads", "Meta Ads", "Blog", "Website"];
const STATUSES = ["draft", "active", "completed", "archived"];
const APPROVALS = [{ value: "draft", label: "Draft" }, { value: "in_review", label: "In review" }, { value: "approved", label: "Approved" }];

export const approvalStyle: Record<string, string> = {
  draft: "bg-muted text-muted-foreground",
  in_review: "bg-amber-soft text-amber-ink",
  approved: "bg-forest-soft text-forest-ink",
};

export type MetricLatest = { id: string; label: string; unit: "number" | "currency" | "percent"; latest: number | null; source: string; date: string | null };

export function CampaignsClient({
  campaigns,
  selected,
  assets,
  personas,
  metrics,
  canEdit,
  canApprove,
  canGenerate,
  planName,
  carousels = [],
  canCreative = false,
}: {
  carousels?: CampaignCarousel[];
  canCreative?: boolean;
  campaigns: Campaign[];
  selected: Campaign | null;
  assets: GeneratedAsset[];
  personas: Persona[];
  metrics: MetricLatest[];
  canEdit: boolean;
  canApprove: boolean;
  canGenerate: boolean;
  planName: string;
}) {
  const router = useRouter();
  const [creating, setCreating] = useState(false);
  return (
    <div className="grid gap-6 lg:grid-cols-[15rem_minmax(0,1fr)]">
      <aside className="lg:sticky lg:top-20 lg:self-start">
        {canEdit && <Button variant="outline" className="mb-2 w-full" onClick={() => setCreating(true)}><Plus /> New campaign</Button>}
        <ul className="space-y-px">
          {campaigns.map((c) => (
            <li key={c.id}>
              <Link href={`/app/campaigns?campaign=${c.id}`} className={cn("block rounded-lg px-2.5 py-1.5 transition-colors", selected?.id === c.id ? "bg-secondary" : "hover:bg-muted/70")}>
                <span className="block truncate text-[0.8125rem]">{c.name}</span>
                <span className="text-muted-foreground text-[0.6875rem] capitalize">{c.status}</span>
              </Link>
            </li>
          ))}
        </ul>
      </aside>
      <div className="min-w-0">
        {selected ? (
          <CampaignDetail key={selected.id} campaign={selected} assets={assets} personas={personas} metrics={metrics} canEdit={canEdit} canApprove={canApprove} canGenerate={canGenerate} planName={planName} carousels={carousels} canCreative={canCreative} />
        ) : (
          <EmptyState icon={Megaphone} title="No campaigns yet" body="A campaign keeps one objective's assets, audience, channels, budget and results together." action={canEdit ? <Button onClick={() => setCreating(true)}><Plus /> New campaign</Button> : undefined} className="min-h-80 justify-center" />
        )}
      </div>
      <NewCampaign open={creating} onOpenChange={setCreating} onCreated={(id) => { router.push(`/app/campaigns?campaign=${id}`); router.refresh(); }} />
    </div>
  );
}

function CampaignDetail({ campaign, assets, personas, metrics, canEdit, canApprove, canGenerate, planName, carousels, canCreative }: { carousels: CampaignCarousel[]; canCreative: boolean; campaign: Campaign; assets: GeneratedAsset[]; personas: Persona[]; metrics: MetricLatest[]; canEdit: boolean; canApprove: boolean; canGenerate: boolean; planName: string }) {
  const router = useRouter();
  const [form, setForm] = useState({
    name: campaign.name,
    objective: campaign.objective,
    audience: campaign.audience,
    brief: campaign.brief,
    status: campaign.status as string,
    channels: campaign.channels ?? [],
    budget: campaign.budget ?? "",
    kpis: campaign.kpis ?? "",
    start_date: campaign.start_date ?? "",
    end_date: campaign.end_date ?? "",
    persona_id: campaign.persona_id ?? "none",
    metric_id: campaign.metric_id ?? "none",
    results_summary: campaign.results_summary ?? "",
  });
  const set = <K extends keyof typeof form>(key: K, value: (typeof form)[K]) => setForm((f) => ({ ...f, [key]: value }));
  const [pending, start] = useTransition();
  const [confirm, setConfirm] = useState(false);
  const metric = metrics.find((m) => m.id === form.metric_id);
  return (
    <div className="space-y-6">
      <form
        className="panel space-y-3.5 p-5"
        onSubmit={(e) => {
          e.preventDefault();
          start(async () => {
            const { ok } = await toastAction(updateCampaign(campaign.id, {
              ...form,
              start_date: form.start_date || null,
              end_date: form.end_date || null,
              persona_id: form.persona_id === "none" ? null : form.persona_id,
              metric_id: form.metric_id === "none" ? null : form.metric_id,
            }), "Campaign saved");
            if (ok) router.refresh();
          });
        }}
      >
        <fieldset disabled={!canEdit} className="space-y-3.5">
          <div className="grid gap-3.5 sm:grid-cols-[1fr_9rem]">
            <Field label="Name" htmlFor="c-name"><Input id="c-name" value={form.name} onChange={(e) => set("name", e.target.value)} required /></Field>
            <Field label="Status" htmlFor="c-status"><AppSelect id="c-status" value={form.status} onChange={(v) => set("status", v)} options={STATUSES.map((s) => ({ value: s, label: s[0].toUpperCase() + s.slice(1) }))} /></Field>
          </div>
          <Field label="Objective" htmlFor="c-objective"><Input id="c-objective" value={form.objective} onChange={(e) => set("objective", e.target.value)} placeholder="What should this campaign achieve?" /></Field>
          <div className="grid gap-3.5 sm:grid-cols-2">
            <Field label="Audience" htmlFor="c-aud"><Input id="c-aud" value={form.audience} onChange={(e) => set("audience", e.target.value)} /></Field>
            <Field label="Persona" htmlFor="c-persona"><AppSelect id="c-persona" value={form.persona_id} onChange={(v) => set("persona_id", v)} options={[{ value: "none", label: "None" }, ...personas.map((p) => ({ value: p.id, label: p.name }))]} /></Field>
            <Field label="Budget" htmlFor="c-budget"><Input id="c-budget" value={form.budget} onChange={(e) => set("budget", e.target.value)} placeholder="e.g. $500 a month" /></Field>
            <div className="grid grid-cols-2 gap-2">
              <Field label="Start" htmlFor="c-start"><Input id="c-start" type="date" value={form.start_date} onChange={(e) => set("start_date", e.target.value)} /></Field>
              <Field label="End" htmlFor="c-end"><Input id="c-end" type="date" value={form.end_date} onChange={(e) => set("end_date", e.target.value)} /></Field>
            </div>
          </div>
          <fieldset>
            <legend className="text-[0.8125rem] font-medium">Channels</legend>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {CHANNELS.map((c) => {
                const on = form.channels.includes(c);
                return (
                  <button type="button" key={c} aria-pressed={on} onClick={() => set("channels", on ? form.channels.filter((x) => x !== c) : [...form.channels, c])} className={cn("inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[0.8125rem] transition-colors", on ? "border-primary bg-forest-soft" : "hover:border-input")}>
                    {on && <Check className="size-3" />}{c}
                  </button>
                );
              })}
            </div>
          </fieldset>
          <Field label="Brief" htmlFor="c-brief"><Textarea id="c-brief" rows={3} value={form.brief} onChange={(e) => set("brief", e.target.value)} placeholder="Key messages, offers, dates, anything assets must include." /></Field>
          <div className="grid gap-3.5 sm:grid-cols-2">
            <Field label="How you'll judge success" htmlFor="c-kpis"><Input id="c-kpis" value={form.kpis} onChange={(e) => set("kpis", e.target.value)} placeholder="e.g. 50 demo requests" /></Field>
            <Field label="Metric to watch" htmlFor="c-metric"><AppSelect id="c-metric" value={form.metric_id} onChange={(v) => set("metric_id", v)} options={[{ value: "none", label: "None" }, ...metrics.map((m) => ({ value: m.id, label: m.label }))]} /></Field>
          </div>
          {metric && (
            <p className="bg-muted/60 rounded-lg px-3 py-2 text-xs leading-relaxed">
              {metric.latest === null ? `No values recorded for ${metric.label} yet.` : `${metric.label}: ${formatMetric(metric.latest, metric.unit)}, recorded ${metric.date ? formatDate(metric.date) : ""} from ${metric.source}.`}{" "}
              <span className="text-muted-foreground">This is the metric overall. It doesn&apos;t prove the campaign caused any change.</span>
            </p>
          )}
          <Field label="Results and what you learned" htmlFor="c-results" hint="Write what really happened, once you know."><Textarea id="c-results" rows={2} value={form.results_summary} onChange={(e) => set("results_summary", e.target.value)} /></Field>
          {canEdit && (
            <div className="flex items-center justify-between gap-2">
              <Button type="submit" disabled={pending}>{pending ? "Saving…" : "Save"}</Button>
              <Button type="button" variant="ghost" size="sm" onClick={() => setConfirm(true)}><Trash2 /> Delete</Button>
            </div>
          )}
        </fieldset>
      </form>

      <CampaignAssets campaign={campaign} form={form} assets={assets} canEdit={canEdit} canApprove={canApprove} canGenerate={canGenerate} planName={planName} />
      {(canCreative || carousels.length > 0) && <CampaignCarousels campaignId={campaign.id} carousels={carousels} canCreate={canCreative && canEdit} />}
      <div className="panel p-4"><Comments entityType="campaign" entityId={campaign.id} /></div>

      <ConfirmDialog
        open={confirm}
        onOpenChange={setConfirm}
        title={`Delete ${campaign.name}?`}
        body="Its assets stay in your library, unassigned."
        onConfirm={async () => {
          const { ok } = await toastAction(deleteCampaign(campaign.id));
          if (ok) {
            router.push("/app/campaigns");
            router.refresh();
          }
        }}
      />
    </div>
  );
}

const CHANNEL_ASSETS: Record<string, string> = { Email: "email_campaign", "Google Ads": "google_ads", "Meta Ads": "meta_ads", Blog: "blog_post", Website: "landing_copy" };

function CampaignAssets({ campaign, form, assets, canEdit, canApprove, canGenerate, planName }: { campaign: Campaign; form: { objective: string; audience: string; brief: string; channels: string[] }; assets: GeneratedAsset[]; canEdit: boolean; canApprove: boolean; canGenerate: boolean; planName: string }) {
  const router = useRouter();
  const run = useWorkflow("marketing_generate");
  const [assetType, setAssetType] = useState("social_posts");
  const [queue, setQueue] = useState<string | null>(null);

  const draft = async (type: string, platform: string) => {
    setQueue(platform || ASSET_TYPES.find((a) => a.id === type)?.label || "");
    await run.run({ assetType: type, objective: form.objective, audience: form.audience, platform, details: form.brief, campaignId: campaign.id });
    setQueue(null);
    router.refresh();
  };
  /** One asset per channel, one after another, so credits are spent visibly and a failure stops the batch. */
  const draftAll = async () => {
    for (const channel of form.channels) {
      const known = ASSET_TYPES.some((a) => a.id === CHANNEL_ASSETS[channel]);
      setQueue(channel);
      const result = await run.run({ assetType: known ? CHANNEL_ASSETS[channel] : "social_posts", objective: form.objective, audience: form.audience, platform: channel, details: form.brief, campaignId: campaign.id });
      if (!result) break;
    }
    setQueue(null);
    router.refresh();
  };
  const running = run.status === "running";

  return (
    <section>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-medium">Assets <span className="text-muted-foreground font-normal tabular-nums">{assets.length}</span></h2>
        {canEdit && canGenerate && (
          <div className="flex flex-wrap items-center gap-2">
            <div className="w-48"><AppSelect aria-label="Asset type" value={assetType} onChange={setAssetType} options={ASSET_TYPES.map((a) => ({ value: a.id, label: a.label }))} /></div>
            <Button size="sm" variant="outline" disabled={running} onClick={() => void draft(assetType, "")}><Plus /> Draft</Button>
            {form.channels.length > 0 && <Button size="sm" disabled={running} onClick={() => void draftAll()}><Wand2 /> Draft for {form.channels.length} channel{form.channels.length > 1 ? "s" : ""}</Button>}
          </div>
        )}
      </div>
      {!canGenerate && <p className="text-muted-foreground mb-3 text-xs">Drafting assets needs the {planName} plan.</p>}
      {running && <div className="mb-3"><WorkflowProgress state={run} title={queue ? `Drafting for ${queue}` : "Drafting"} /></div>}
      {run.status === "error" && <div className="mb-3"><ErrorNote message={run.error!} code={run.errorCode} /></div>}
      {assets.length === 0 ? (
        <p className="text-muted-foreground rounded-xl border border-dashed px-4 py-8 text-center text-[0.8125rem]">No assets yet. Drafts appear here for review. Nothing is published or sent from Growth OS.</p>
      ) : (
        <ul className="panel divide-y">
          {assets.map((a) => (
            <li key={a.id} className="flex flex-wrap items-center gap-3 px-4 py-2.5">
              <Link href={`/app/marketing?asset=${a.id}&campaign=${campaign.id}`} className="group min-w-0 flex-1">
                <span className="block truncate text-[0.8125rem] font-medium">{a.title}</span>
                <span className="text-muted-foreground text-xs">{ASSET_TYPES.find((t) => t.id === a.asset_type)?.label ?? a.asset_type} · <TimeAgo date={a.created_at} />{a.is_fallback ? " · Template" : ""}</span>
              </Link>
              <div className="w-32">
                <AppSelect
                  aria-label={`Approval for ${a.title}`}
                  value={a.approval}
                  disabled={!canEdit}
                  options={canApprove ? APPROVALS : APPROVALS.filter((o) => o.value !== "approved" || a.approval === "approved")}
                  onChange={async (value) => {
                    const { ok } = await toastAction(setAssetApproval(a.id, value));
                    if (ok) router.refresh();
                  }}
                />
              </div>
              <Link href={`/app/marketing?asset=${a.id}&campaign=${campaign.id}`} aria-label={`Open ${a.title}`} className="text-muted-foreground hover:text-foreground"><ArrowRight className="size-4" /></Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function NewCampaign({ open, onOpenChange, onCreated }: { open: boolean; onOpenChange: (open: boolean) => void; onCreated: (id: string) => void }) {
  const [name, setName] = useState("");
  const [objective, setObjective] = useState("");
  const [pending, start] = useTransition();
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader><DialogTitle>New campaign</DialogTitle></DialogHeader>
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            start(async () => {
              const { ok, data } = await toastAction(createCampaign({ name, objective }), "Campaign created");
              if (ok && data) {
                setName("");
                setObjective("");
                onOpenChange(false);
                onCreated(data.id);
              }
            });
          }}
        >
          <Field label="Name" htmlFor="nc-name"><Input id="nc-name" value={name} onChange={(e) => setName(e.target.value)} required autoFocus /></Field>
          <Field label="Objective" htmlFor="nc-obj"><Input id="nc-obj" value={objective} onChange={(e) => setObjective(e.target.value)} /></Field>
          <DialogFooter><Button type="submit" disabled={pending || !name.trim()}>{pending ? "Creating…" : "Create campaign"}</Button></DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
