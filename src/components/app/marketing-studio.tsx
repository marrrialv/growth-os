"use client";

import { AnimatePresence, motion } from "motion/react";
import { BookmarkPlus, Download, FolderPlus, History, PenLine, RefreshCw, Save, Sparkles, Trash2, Wand2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { AppSelect } from "@/components/ui/app-select";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { assignAssetCampaign, createCampaign, deleteAsset, deleteCampaign, saveMarketingEdits, updateCampaign } from "@/lib/actions/library";
import { deleteTemplate, listAssetVersions, restoreAssetVersion, saveTemplate, setAssetApproval } from "@/lib/actions/platform";
import { ASSET_GROUPS, ASSET_TYPES, PLATFORMS, TONES } from "@/lib/ai/catalog";
import { useWorkflow } from "@/lib/ai/client";
import { downloadText } from "@/lib/ai/views";
import type { Campaign, GeneratedAsset } from "@/lib/domain";
import { cn } from "@/lib/utils";
import { FeedbackButtons } from "./feedback-buttons";
import { ShareButton } from "./share-button";
import { TimeAgo, ConfirmDialog, ContextChips, CopyButton, EmptyState, ErrorNote, Field, PreviewBanner, WorkflowProgress, toastAction } from "./primitives";

type Piece = { label: string; content: string; notes: string };
type Output = { title: string; pieces: Piece[]; rationale: string; assumptions: string[] };

const asMarkdown = (title: string, pieces: Piece[]) => [`# ${title}`, ...pieces.map((p) => `\n## ${p.label}\n\n${p.content}`)].join("\n");

export function MarketingStudio({
  assets,
  selected,
  campaigns,
  activeCampaign,
  defaultAudience,
  templates,
  canApprove,
}: {
  templates: { id: string; name: string; inputs: Record<string, string> }[];
  canApprove: boolean;
  assets: GeneratedAsset[];
  selected: GeneratedAsset | null;
  campaigns: Campaign[];
  activeCampaign: string | null;
  defaultAudience: string;
}) {
  const router = useRouter();
  const run = useWorkflow("marketing_generate");
  const inputs = (selected?.inputs ?? {}) as Record<string, string>;
  const [assetType, setAssetType] = useState(inputs.assetType || "social_posts");
  const [objective, setObjective] = useState(inputs.objective ?? "");
  const [audience, setAudience] = useState(inputs.audience ?? defaultAudience);
  const [platform, setPlatform] = useState(inputs.platform || "Any");
  const [tone, setTone] = useState(inputs.tone || TONES[0]);
  const [format, setFormat] = useState(inputs.format ?? "");
  const [details, setDetails] = useState(inputs.details ?? "");
  const [campaignId, setCampaignId] = useState<string>(selected?.campaign_id ?? activeCampaign ?? "none");
  const [newCampaign, setNewCampaign] = useState(false);

  const brief = () => ({
    assetType,
    objective,
    audience,
    platform: platform === "Any" ? "" : platform,
    tone,
    format,
    details,
    campaignId: campaignId === "none" ? null : campaignId,
  });

  const finish = (href?: string) => {
    if (href) {
      router.push(href);
      router.refresh();
    }
  };
  const applyTemplate = (inputs: Record<string, string>) => {
    if (inputs.assetType) setAssetType(inputs.assetType);
    setObjective(inputs.objective ?? "");
    setAudience(inputs.audience ?? defaultAudience);
    setPlatform(inputs.platform || "Any");
    if (inputs.tone) setTone(inputs.tone);
    setFormat(inputs.format ?? "");
    setDetails(inputs.details ?? "");
  };
  const generate = async () => finish((await run.run({ ...brief(), refine: null }))?.href);
  // Regenerating and refining add a version to the same asset, so earlier text can always be restored.
  const regenerate = async () => finish((await run.run({ ...brief(), refine: null, assetId: selected?.id ?? null }))?.href);
  const refine = async (instruction: string, previous: string) => finish((await run.run({ ...brief(), refine: { previous, instruction }, assetId: selected?.id ?? null }))?.href);

  const running = run.status === "running";
  const visibleAssets = activeCampaign ? assets.filter((a) => a.campaign_id === activeCampaign) : assets;
  const campaignOptions = useMemo(() => [{ value: "none", label: "No campaign" }, ...campaigns.map((c) => ({ value: c.id, label: c.name }))], [campaigns]);
  const assetOptions = useMemo(() => ASSET_TYPES.map((a) => ({ value: a.id, label: a.label })), []);

  return (
    <div className="grid gap-6 xl:grid-cols-[19rem_minmax(0,1fr)_14rem]">
      <div className="xl:sticky xl:top-20 xl:self-start">
        <div className="panel space-y-3.5 p-4">
          <TemplateBar templates={templates} onApply={applyTemplate} brief={() => brief() as unknown as Record<string, unknown>} />
          <Field label="What to create" htmlFor="asset-type">
            <AppSelect id="asset-type" value={assetType} onChange={setAssetType} options={assetOptions} />
            <p className="text-muted-foreground text-xs">{ASSET_GROUPS.find((g) => ASSET_TYPES.find((a) => a.id === assetType)?.group === g)}</p>
          </Field>
          <Field label="Objective" htmlFor="objective">
            <Input id="objective" value={objective} onChange={(e) => setObjective(e.target.value)} placeholder="e.g. Book more demo calls" />
          </Field>
          <Field label="Target audience" htmlFor="audience">
            <Input id="audience" value={audience} onChange={(e) => setAudience(e.target.value)} />
          </Field>
          <div className="space-y-3.5">
            <Field label="Platform" htmlFor="platform">
              <AppSelect id="platform" value={platform} onChange={setPlatform} options={PLATFORMS.map((p) => ({ value: p, label: p }))} />
            </Field>
            <Field label="Tone" htmlFor="tone">
              <AppSelect id="tone" value={tone} onChange={setTone} options={TONES.map((t) => ({ value: t, label: t }))} />
            </Field>
          </div>
          <Field label="Format" htmlFor="format">
            <Input id="format" value={format} onChange={(e) => setFormat(e.target.value)} placeholder="e.g. Short, with a list" />
          </Field>
          <Field label="Campaign details" htmlFor="details">
            <Textarea id="details" rows={3} value={details} onChange={(e) => setDetails(e.target.value)} placeholder="Launch dates, offers, key points…" />
          </Field>
          <Field label="Save to campaign" htmlFor="campaign">
            <AppSelect id="campaign" value={campaignId} onChange={setCampaignId} options={campaignOptions} />
          </Field>
          <Button className="w-full" onClick={generate} disabled={running}>
            <Wand2 /> {running ? "Writing…" : "Generate"}
          </Button>
          <p className="text-muted-foreground text-xs leading-snug">Uses your saved business context and latest audit.</p>
        </div>
      </div>

      <div className="min-w-0">
        <AnimatePresence mode="wait">
          {running ? (
            <WorkflowProgress key="progress" state={run} title="Drafting" />
          ) : (
            <motion.div key={selected?.id ?? "empty"} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
              {run.status === "error" && <div className="mb-4"><ErrorNote message={run.error!} code={run.errorCode} onRetry={generate} /></div>}
              {run.result && <ContextChips sources={run.result.sources} />}
              {selected ? (
                <AssetEditor key={`${selected.id}:${selected.updated_at}`} asset={selected} campaigns={campaignOptions} onRegenerate={regenerate} onRefine={refine} canApprove={canApprove} />
              ) : (
                run.status !== "error" && (
                  <EmptyState icon={PenLine} title="Your drafts will appear here" body="Choose a format, set the objective and generate. Everything is saved, editable and exportable." className="min-h-96 justify-center" />
                )
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      <aside className="space-y-5 xl:sticky xl:top-20 xl:self-start">
        <div>
          <div className="flex items-center justify-between px-2 pb-1">
            <p className="section-label">Campaigns</p>
            <button onClick={() => setNewCampaign(true)} className="text-muted-foreground hover:text-foreground p-0.5" aria-label="New campaign"><FolderPlus className="size-3.5" /></button>
          </div>
          <ul className="space-y-px">
            <li>
              <Link href="/app/marketing" className={cn("block rounded-lg px-2 py-1 text-[0.8125rem] transition-colors", !activeCampaign ? "bg-secondary font-medium" : "hover:bg-muted/70")}>All assets</Link>
            </li>
            {campaigns.map((c) => (
              <li key={c.id} className="group relative">
                <Link href={`/app/marketing?campaign=${c.id}`} className={cn("block truncate rounded-lg px-2 py-1 pr-6 text-[0.8125rem] transition-colors", activeCampaign === c.id ? "bg-secondary font-medium" : "hover:bg-muted/70")}>{c.name}</Link>
              </li>
            ))}
          </ul>
          {activeCampaign && <CampaignControls campaign={campaigns.find((c) => c.id === activeCampaign)} />}
        </div>
        <div>
          <p className="section-label px-2 pb-1">Library</p>
          {visibleAssets.length === 0 ? (
            <p className="text-muted-foreground px-2 text-[0.8125rem]">No assets yet.</p>
          ) : (
            <ul className="space-y-px">
              {visibleAssets.map((a) => (
                <li key={a.id}>
                  <Link href={`/app/marketing?asset=${a.id}${activeCampaign ? `&campaign=${activeCampaign}` : ""}`} className={cn("block rounded-lg px-2 py-1.5 transition-colors", selected?.id === a.id ? "bg-secondary" : "hover:bg-muted/70")}>
                    <span className="line-clamp-2 text-[0.8125rem] leading-snug">{a.title}</span>
                    <span className="text-muted-foreground block text-[0.6875rem]"><TimeAgo date={a.created_at} /></span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      </aside>

      <NewCampaignDialog open={newCampaign} onOpenChange={setNewCampaign} onCreated={(id) => { setCampaignId(id); router.refresh(); }} />
    </div>
  );
}

function AssetEditor({
  asset,
  campaigns,
  onRegenerate,
  onRefine,
  canApprove,
}: {
  canApprove: boolean;
  asset: GeneratedAsset;
  campaigns: { value: string; label: string }[];
  onRegenerate: () => void;
  onRefine: (instruction: string, previous: string) => void;
}) {
  const router = useRouter();
  const output = asset.content as unknown as Output;
  const [title, setTitle] = useState(asset.title);
  const [pieces, setPieces] = useState<Piece[]>(output.pieces ?? []);
  const [dirty, setDirty] = useState(false);
  const [saving, startSave] = useTransition();
  const [instruction, setInstruction] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [versions, setVersions] = useState(false);

  const edit = (index: number, content: string) => {
    setPieces((all) => all.map((p, i) => (i === index ? { ...p, content } : p)));
    setDirty(true);
  };

  const save = () =>
    startSave(async () => {
      const { ok } = await toastAction(saveMarketingEdits(asset.id, { title, pieces }), "Saved");
      if (ok) setDirty(false);
    });

  const markdown = asMarkdown(title, pieces);

  return (
    <div>
      <PreviewBanner show={asset.is_fallback} />
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Input
          aria-label="Title"
          value={title}
          onChange={(e) => {
            setTitle(e.target.value);
            setDirty(true);
          }}
          className="h-9 min-w-48 flex-1 border-transparent bg-transparent px-1.5 text-base font-medium tracking-tight shadow-none hover:border-input"
        />
        <AnimatePresence>
          {dirty && (
            <motion.span initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.95 }}>
              <Button size="sm" onClick={save} disabled={saving}><Save /> {saving ? "Saving…" : "Save"}</Button>
            </motion.span>
          )}
        </AnimatePresence>
        <CopyButton text={markdown} label="Copy all" className="mx-1" />
        <Button size="sm" variant="outline" onClick={() => downloadText(`${title}.md`, markdown)}><Download /> Export</Button>
        <Button size="sm" variant="outline" onClick={onRegenerate}><RefreshCw /> Regenerate</Button>
        <ShareButton entityType="asset" entityId={asset.id} />
        <Button size="sm" variant="ghost" onClick={() => setVersions(true)}><History /> v{asset.version}</Button>
        <Button size="sm" variant="ghost" onClick={() => setConfirmDelete(true)} aria-label="Delete asset"><Trash2 /></Button>
      </div>

      <div className="space-y-3">
        {pieces.map((piece, i) => (
          <article key={i} className="panel overflow-hidden">
            <header className="flex items-center justify-between gap-3 border-b px-4 py-2">
              <h3 className="truncate text-[0.8125rem] font-medium">{piece.label}</h3>
              <CopyButton text={piece.content} />
            </header>
            <Textarea
              aria-label={piece.label}
              value={piece.content}
              onChange={(e) => edit(i, e.target.value)}
              rows={Math.min(14, Math.max(3, piece.content.split("\n").length + Math.ceil(piece.content.length / 90)))}
              className="rounded-none border-0 bg-transparent px-4 py-3 text-sm leading-relaxed shadow-none focus-visible:ring-0"
            />
            {piece.notes && <p className="text-muted-foreground border-t px-4 py-2 text-xs">{piece.notes}</p>}
          </article>
        ))}
      </div>

      <form
        className="panel mt-4 flex items-center gap-2 p-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (instruction.trim()) onRefine(instruction, markdown);
        }}
      >
        <Sparkles className="text-muted-foreground ml-1.5 size-4 shrink-0" />
        <Input
          aria-label="Refine this draft"
          value={instruction}
          onChange={(e) => setInstruction(e.target.value)}
          placeholder="Refine: make it shorter, more direct, add an objection…"
          className="border-0 bg-transparent shadow-none focus-visible:ring-0"
        />
        <Button type="submit" size="sm" variant="secondary" disabled={!instruction.trim()}>Refine</Button>
      </form>

      {(output.rationale || output.assumptions?.length > 0) && (
        <div className="text-muted-foreground mt-4 space-y-1 text-xs leading-relaxed">
          {output.rationale && <p>{output.rationale}</p>}
          {output.assumptions?.length > 0 && <p>Assumes: {output.assumptions.join("; ")}</p>}
        </div>
      )}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        {asset.generation_id && !asset.is_fallback ? <FeedbackButtons generationId={asset.generation_id} /> : <span />}
        <p className="text-muted-foreground text-xs">Growth OS doesn&apos;t publish or send anything. Copy this into the platform when it&apos;s ready.</p>
      </div>
      <div className="mt-4 grid max-w-lg gap-3 sm:grid-cols-2">
        <Field label="Approval" htmlFor="asset-approval">
          <AppSelect
            id="asset-approval"
            value={asset.approval}
            options={[{ value: "draft", label: "Draft" }, { value: "in_review", label: "In review" }, ...(canApprove || asset.approval === "approved" ? [{ value: "approved", label: "Approved" }] : [])]}
            onChange={async (value) => {
              const { ok } = await toastAction(setAssetApproval(asset.id, value));
              if (ok) router.refresh();
            }}
          />
        </Field>
        <Field label="Campaign" htmlFor="asset-campaign">
          <AppSelect
            id="asset-campaign"
            value={asset.campaign_id ?? "none"}
            options={campaigns}
            onChange={async (value) => {
              const { ok } = await toastAction(assignAssetCampaign(asset.id, value === "none" ? null : value), "Campaign updated");
              if (ok) router.refresh();
            }}
          />
        </Field>
      </div>
      {versions && <VersionsDialog asset={asset} onClose={() => setVersions(false)} />}
      <ConfirmDialog
        open={confirmDelete}
        onOpenChange={setConfirmDelete}
        title="Delete this asset?"
        body="This draft will be permanently removed from your library."
        onConfirm={async () => {
          const { ok } = await toastAction(deleteAsset(asset.id));
          if (ok) {
            router.push("/app/marketing");
            router.refresh();
          }
        }}
      />
    </div>
  );
}

type VersionRow = { id: string; version: number; title: string; content: Record<string, unknown>; note: string; created_at: string };

function VersionsDialog({ asset, onClose }: { asset: GeneratedAsset; onClose: () => void }) {
  const router = useRouter();
  const [rows, setRows] = useState<VersionRow[] | null>(null);
  const [pending, start] = useTransition();
  useEffect(() => {
    let live = true;
    void listAssetVersions(asset.id).then((result) => {
      if (live) setRows(result.ok ? result.data : []);
    });
    return () => {
      live = false;
    };
  }, [asset.id]);
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[85dvh] overflow-y-auto">
        <DialogHeader><DialogTitle>Version history</DialogTitle></DialogHeader>
        <p className="text-muted-foreground text-[0.8125rem]">This is version {asset.version}. Restoring keeps the current text in history, so nothing is lost.</p>
        {rows === null ? (
          <div className="shimmer h-12 rounded-lg" aria-hidden />
        ) : rows.length === 0 ? (
          <p className="text-muted-foreground py-6 text-center text-[0.8125rem]">No earlier versions yet.</p>
        ) : (
          <ul className="divide-y rounded-lg border">
            {rows.map((row) => (
              <li key={row.id} className="flex items-center gap-3 px-3 py-2 text-[0.8125rem]">
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">v{row.version}: {row.title}</span>
                  <span className="text-muted-foreground block truncate text-xs">{row.note} · <TimeAgo date={row.created_at} /></span>
                </span>
                <Button size="sm" variant="outline" disabled={pending} onClick={() => start(async () => { const { ok } = await toastAction(restoreAssetVersion(asset.id, row.id), "Restored"); if (ok) { onClose(); router.refresh(); } })}>Restore</Button>
              </li>
            ))}
          </ul>
        )}
      </DialogContent>
    </Dialog>
  );
}

function TemplateBar({ templates, onApply, brief }: { templates: { id: string; name: string; inputs: Record<string, string> }[]; onApply: (inputs: Record<string, string>) => void; brief: () => Record<string, unknown> }) {
  const router = useRouter();
  const [naming, setNaming] = useState(false);
  const [name, setName] = useState("");
  const [pending, start] = useTransition();
  return (
    <div className="flex items-center gap-1.5">
      {templates.length > 0 && (
        <div className="min-w-0 flex-1">
          <AppSelect aria-label="Start from a saved brief" placeholder="Saved briefs" value="" onChange={(id) => { const t = templates.find((x) => x.id === id); if (t) onApply(t.inputs); }} options={templates.map((t) => ({ value: t.id, label: t.name }))} />
        </div>
      )}
      <Button type="button" size="sm" variant="ghost" className={templates.length ? "" : "w-full"} onClick={() => setNaming(true)}><BookmarkPlus /> Save brief</Button>
      <Dialog open={naming} onOpenChange={setNaming}>
        <DialogContent>
          <DialogHeader><DialogTitle>Save this brief</DialogTitle></DialogHeader>
          <form
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              start(async () => {
                const { ok } = await toastAction(saveTemplate("marketing", name, brief()), "Saved. Find it at the top of this form.");
                if (ok) {
                  setName("");
                  setNaming(false);
                  router.refresh();
                }
              });
            }}
          >
            <Field label="Name" htmlFor="tpl-name"><Input id="tpl-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Weekly LinkedIn posts" required autoFocus /></Field>
            {templates.length > 0 && (
              <ul className="divide-y rounded-lg border">
                {templates.map((t) => (
                  <li key={t.id} className="flex items-center justify-between gap-2 px-3 py-1.5 text-[0.8125rem]">
                    <span className="truncate">{t.name}</span>
                    <button type="button" aria-label={`Delete ${t.name}`} className="text-muted-foreground hover:text-destructive" onClick={() => start(async () => { const { ok } = await toastAction(deleteTemplate(t.id)); if (ok) router.refresh(); })}><Trash2 className="size-3.5" /></button>
                  </li>
                ))}
              </ul>
            )}
            <DialogFooter><Button type="submit" disabled={pending || !name.trim()}>Save</Button></DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function NewCampaignDialog({ open, onOpenChange, onCreated }: { open: boolean; onOpenChange: (open: boolean) => void; onCreated: (id: string) => void }) {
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
          <Field label="Name" htmlFor="campaign-name"><Input id="campaign-name" value={name} onChange={(e) => setName(e.target.value)} required autoFocus /></Field>
          <Field label="Objective" htmlFor="campaign-objective"><Input id="campaign-objective" value={objective} onChange={(e) => setObjective(e.target.value)} /></Field>
          <DialogFooter><Button type="submit" disabled={pending || !name.trim()}>{pending ? "Creating…" : "Create campaign"}</Button></DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function CampaignControls({ campaign }: { campaign?: Campaign }) {
  const router = useRouter();
  const [confirm, setConfirm] = useState(false);
  if (!campaign) return null;
  return (
    <div className="mt-2 space-y-1.5 rounded-lg border p-2">
      {campaign.objective && <p className="text-muted-foreground text-xs leading-snug">{campaign.objective}</p>}
      <AppSelect
        aria-label="Campaign status"
        value={campaign.status}
        options={["draft", "active", "completed", "archived"].map((s) => ({ value: s, label: s[0].toUpperCase() + s.slice(1) }))}
        onChange={async (status) => {
          const { ok } = await toastAction(updateCampaign(campaign.id, { status }));
          if (ok) router.refresh();
        }}
      />
      <button onClick={() => setConfirm(true)} className="text-muted-foreground hover:text-destructive text-xs transition-colors">Delete campaign</button>
      <ConfirmDialog
        open={confirm}
        onOpenChange={setConfirm}
        title="Delete this campaign?"
        body="Its assets stay in your library, unassigned."
        onConfirm={async () => {
          const { ok } = await toastAction(deleteCampaign(campaign.id));
          if (ok) {
            router.push("/app/marketing");
            router.refresh();
          }
        }}
      />
    </div>
  );
}
