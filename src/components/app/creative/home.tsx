"use client";

import { motion } from "motion/react";
import { Copy, Heart, ImagePlus, Images, LayoutTemplate, Lightbulb, MoreHorizontal, Palette, Plus, Search, Sparkles, Star, Trash2, Wand2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useRef, useState, useTransition } from "react";
import { toast } from "sonner";
import { Button, buttonVariants } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { AppSelect } from "@/components/ui/app-select";
import { Textarea } from "@/components/ui/textarea";
import { createFromTemplate, deleteCreativeAsset, deleteCreativeProject, deleteCreativeTemplate, describeCreativeAsset, duplicateCreativeProject, updateCreativeProject, updateCreativeTemplate } from "@/lib/actions/creative";
import { useWorkflow } from "@/lib/ai/client";
import { FORMATS, FORMAT_LIST } from "@/lib/creative/formats";
import { FORMAT_IDEAS, IDEA_CATEGORIES, TREND_SOURCES } from "@/lib/creative/ideas";
import { OBJECTIVES, THEMES, type AssetKind, type BrandKit, type Concept, type FormatId, type StyleAnalysis } from "@/lib/creative/types";
import { cn, formatDate } from "@/lib/utils";
import { ConfirmDialog, EmptyState, ErrorNote, TimeAgo, toastAction } from "../primitives";
import { BrandKitCard, BrandKitDialog } from "./brand-kit";
import { ASSET_KINDS, AssetImage, FormatBadge, aspect, kindLabel, uploadAsset, type ClientAsset } from "./shared";

export type ProjectSummary = {
  id: string;
  name: string;
  format: FormatId;
  objective: string;
  status: "draft" | "ready" | "archived";
  favorite: boolean;
  thumbnail: string;
  campaign_id: string | null;
  is_fallback: boolean;
  source: string;
  concept: Concept | null;
  created_at: string;
  updated_at: string;
};

export type TemplateSummary = { id: string; name: string; format: FormatId; theme: string; favorite: boolean; created_at: string; layouts?: string[]; design?: undefined };

type Tab = "projects" | "brand" | "images" | "ideas";

export function CreativeHome(props: {
  projects: ProjectSummary[];
  kits: BrandKit[];
  templates: TemplateSummary[];
  assets: ClientAsset[];
  campaigns: { id: string; name: string }[];
  canEdit: boolean;
  initialTab: Tab;
}) {
  const [tab, setTab] = useState<Tab>(props.initialTab);
  const tabs: { id: Tab; label: string; icon: typeof Images; count?: number }[] = [
    { id: "projects", label: "Projects", icon: LayoutTemplate, count: props.projects.length },
    { id: "brand", label: "Brand kits", icon: Palette, count: props.kits.length },
    { id: "images", label: "Images", icon: Images, count: props.assets.length },
    { id: "ideas", label: "Format ideas", icon: Lightbulb },
  ];
  return (
    <div>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div role="tablist" aria-label="Creative Studio" className="bg-muted/60 flex flex-wrap gap-0.5 rounded-xl p-1">
          {tabs.map((t) => (
            <button key={t.id} role="tab" aria-selected={tab === t.id} onClick={() => setTab(t.id)} className={cn("relative flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[0.8125rem] transition-colors", tab !== t.id && "text-muted-foreground hover:text-foreground")}>
              {tab === t.id && <motion.span layoutId="creative-tab" className="bg-background absolute inset-0 rounded-lg shadow-sm" transition={{ type: "spring", bounce: 0.2, duration: 0.4 }} />}
              <t.icon className="relative size-3.5" />
              <span className="relative">{t.label}</span>
              {t.count != null && <span className="text-muted-foreground relative font-mono text-[0.6875rem] tabular-nums">{t.count}</span>}
            </button>
          ))}
        </div>
        {props.canEdit && (
          <Link href="/app/creative/new" className={buttonVariants()}>
            <Plus /> New carousel
          </Link>
        )}
      </div>
      {tab === "projects" && <ProjectsTab {...props} />}
      {tab === "brand" && <BrandTab kits={props.kits} assets={props.assets} canEdit={props.canEdit} />}
      {tab === "images" && <ImagesTab assets={props.assets} canEdit={props.canEdit} />}
      {tab === "ideas" && <IdeasTab />}
    </div>
  );
}

// Projects --------------------------------------------------------------------------

function ProjectsTab({ projects, templates, campaigns, canEdit }: { projects: ProjectSummary[]; templates: TemplateSummary[]; campaigns: { id: string; name: string }[]; canEdit: boolean }) {
  const [query, setQuery] = useState("");
  const [format, setFormat] = useState("all");
  const [campaign, setCampaign] = useState("all");
  const [favorites, setFavorites] = useState(false);
  const [showArchived, setShowArchived] = useState(false);
  const campaignName = useMemo(() => new Map(campaigns.map((c) => [c.id, c.name])), [campaigns]);
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return projects.filter((p) =>
      (format === "all" || p.format === format) &&
      (campaign === "all" || (campaign === "none" ? !p.campaign_id : p.campaign_id === campaign)) &&
      (!favorites || p.favorite) &&
      (showArchived || p.status !== "archived") &&
      (!q || p.name.toLowerCase().includes(q) || (p.concept?.hook ?? "").toLowerCase().includes(q)),
    );
  }, [projects, query, format, campaign, favorites, showArchived]);

  if (!projects.length && !templates.length) {
    return (
      <EmptyState
        icon={LayoutTemplate}
        title="Make your first carousel"
        body="Start from your business, from a post you like, or from an idea. Growth OS writes the slides and lays them out with your brand, and you edit everything."
        action={canEdit ? <Link href="/app/creative/new" className={buttonVariants()}><Sparkles /> Start a carousel</Link> : undefined}
        className="min-h-80 justify-center"
      />
    );
  }

  return (
    <div className="space-y-8">
      <div>
        <div className="mb-4 flex flex-wrap items-center gap-2">
          <div className="relative min-w-52 flex-1">
            <Search className="text-muted-foreground absolute top-1/2 left-3 size-3.5 -translate-y-1/2" />
            <Input aria-label="Search projects" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search by name or hook" className="pl-8.5" />
          </div>
          <AppSelect aria-label="Platform" value={format} onChange={setFormat} className="w-44" options={[{ value: "all", label: "All platforms" }, ...FORMAT_LIST.map((f) => ({ value: f.id, label: f.short }))]} />
          <AppSelect aria-label="Campaign" value={campaign} onChange={setCampaign} className="w-48" options={[{ value: "all", label: "All campaigns" }, { value: "none", label: "No campaign" }, ...campaigns.map((c) => ({ value: c.id, label: c.name }))]} />
          <Button variant={favorites ? "secondary" : "outline"} onClick={() => setFavorites((v) => !v)} aria-pressed={favorites}>
            <Heart className={cn(favorites && "fill-current")} /> Favorites
          </Button>
          <Button variant={showArchived ? "secondary" : "ghost"} onClick={() => setShowArchived((v) => !v)} aria-pressed={showArchived}>
            Archived
          </Button>
        </div>
        {filtered.length === 0 ? (
          <p className="text-muted-foreground py-12 text-center text-[0.8125rem]">Nothing matches that.</p>
        ) : (
          <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
            {filtered.map((p) => <ProjectCard key={p.id} project={p} campaign={p.campaign_id ? campaignName.get(p.campaign_id) : undefined} canEdit={canEdit} />)}
          </ul>
        )}
      </div>
      {templates.length > 0 && <Templates templates={templates} canEdit={canEdit} />}
    </div>
  );
}

function ProjectCard({ project: p, campaign, canEdit }: { project: ProjectSummary; campaign?: string; canEdit: boolean }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [confirm, setConfirm] = useState(false);
  const objective = OBJECTIVES.find((o) => o.id === p.objective)?.label;
  const other: FormatId[] = (Object.keys(FORMATS) as FormatId[]).filter((f) => f !== p.format);
  return (
    <li className={cn("group relative", pending && "opacity-60")}>
      <Link href={`/app/creative/${p.id}`} className="block">
        <div className="bg-muted relative overflow-hidden rounded-xl border transition-transform group-hover:-translate-y-0.5" style={{ aspectRatio: aspect(p.format) }}>
          {p.thumbnail ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={p.thumbnail} alt="" className="size-full object-cover" />
          ) : (
            <span className="text-muted-foreground flex size-full flex-col items-center justify-center gap-1 p-3 text-center text-xs">
              <LayoutTemplate className="size-5" />
              {p.concept ? "Not rendered yet" : "No slides yet"}
            </span>
          )}
          <span className="absolute top-2 left-2 flex gap-1">
            <FormatBadge format={p.format} className="bg-background/85 text-foreground backdrop-blur" />
            {p.is_fallback && <span className="bg-amber-soft text-amber-ink rounded-md px-1.5 py-0.5 text-[0.625rem]">Preview</span>}
          </span>
          {p.favorite && <Heart className="text-bubblegum absolute top-2 right-2 size-4 fill-current drop-shadow" />}
        </div>
        <p className="mt-2 truncate text-[0.8125rem] font-medium">{p.name}</p>
        <p className="text-muted-foreground truncate text-xs">
          {[objective, campaign, p.status === "ready" ? "Ready" : p.status === "archived" ? "Archived" : null].filter(Boolean).join(" · ")}
        </p>
        <p className="text-muted-foreground text-[0.6875rem]"><TimeAgo date={p.updated_at} /></p>
      </Link>
      {canEdit && (
        <DropdownMenu>
          <DropdownMenuTrigger render={<Button variant="secondary" size="icon-sm" aria-label={`Options for ${p.name}`} className="absolute right-2 bottom-[4.4rem] opacity-0 shadow-sm group-hover:opacity-100 focus-visible:opacity-100 data-popup-open:opacity-100" />}>
            <MoreHorizontal />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-56">
            <DropdownMenuItem onClick={() => start(async () => { await toastAction(updateCreativeProject(p.id, { favorite: !p.favorite })); router.refresh(); })}>
              <Heart /> {p.favorite ? "Remove from favorites" : "Add to favorites"}
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => start(async () => { const r = await toastAction(duplicateCreativeProject(p.id), "Duplicated"); if (r.data) router.refresh(); })}>
              <Copy /> Duplicate
            </DropdownMenuItem>
            {other.map((f) => (
              <DropdownMenuItem key={f} onClick={() => start(async () => { const r = await toastAction(duplicateCreativeProject(p.id, f)); if (r.data) router.push(`/app/creative/${r.data.id}`); })}>
                <Wand2 /> Make a {FORMATS[f].short} version
              </DropdownMenuItem>
            ))}
            <DropdownMenuItem onClick={() => start(async () => { await toastAction(updateCreativeProject(p.id, { status: p.status === "archived" ? "draft" : "archived" })); router.refresh(); })}>
              {p.status === "archived" ? "Restore" : "Archive"}
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem variant="destructive" onClick={() => setConfirm(true)}>
              <Trash2 /> Delete
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      )}
      <ConfirmDialog open={confirm} onOpenChange={setConfirm} title={`Delete "${p.name}"?`} body="The project and its saved versions are deleted. Images you uploaded stay in your library." onConfirm={async () => { await toastAction(deleteCreativeProject(p.id), "Deleted"); router.refresh(); }} />
    </li>
  );
}

function Templates({ templates, canEdit }: { templates: TemplateSummary[]; canEdit: boolean }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const sorted = [...templates].sort((a, b) => Number(b.favorite) - Number(a.favorite));
  return (
    <section>
      <h2 className="font-display mb-1 text-base font-semibold tracking-tight">Your templates</h2>
      <p className="text-muted-foreground mb-3 text-xs">Designs you saved from a project. Using one keeps its theme and slide layouts and writes new words.</p>
      <ul className={cn("panel divide-y", pending && "opacity-60")}>
        {sorted.map((t) => (
          <li key={t.id} className="flex flex-wrap items-center gap-3 px-4 py-2.5">
            <button aria-label={t.favorite ? "Unfavorite" : "Favorite"} disabled={!canEdit} onClick={() => start(async () => { await toastAction(updateCreativeTemplate(t.id, { favorite: !t.favorite })); router.refresh(); })}>
              <Star className={cn("size-4", t.favorite ? "fill-tangerine text-tangerine" : "text-muted-foreground")} />
            </button>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[0.8125rem] font-medium">{t.name}</span>
              <span className="text-muted-foreground block truncate text-xs">
                {FORMATS[t.format].short} · {THEMES.find((x) => x.id === t.theme)?.label} · {(t.layouts ?? []).length} slides: {(t.layouts ?? []).join(", ")}
              </span>
            </span>
            <span className="text-muted-foreground text-xs">{formatDate(t.created_at, { month: "short", day: "numeric" })}</span>
            {canEdit && (
              <>
                <Link href={`/app/creative/new?template=${t.id}`} className={buttonVariants({ size: "sm" })}>Write new slides</Link>
                <Button size="sm" variant="outline" onClick={() => start(async () => { const r = await toastAction(createFromTemplate(t.id)); if (r.data) router.push(`/app/creative/${r.data.id}`); })}>Copy design</Button>
                <Button size="icon-sm" variant="ghost" aria-label={`Delete template ${t.name}`} onClick={() => start(async () => { await toastAction(deleteCreativeTemplate(t.id), "Template deleted"); router.refresh(); })}><Trash2 /></Button>
              </>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

// Brand kits ------------------------------------------------------------------------

function BrandTab({ kits, assets, canEdit }: { kits: BrandKit[]; assets: ClientAsset[]; canEdit: boolean }) {
  const [editing, setEditing] = useState<BrandKit | "new" | null>(null);
  return (
    <div>
      {kits.length === 0 ? (
        <EmptyState icon={Palette} title="Set up your brand kit" body="Your logo, colors, fonts and style. Every carousel uses it automatically, so slides look like you from the first draft." action={canEdit ? <Button onClick={() => setEditing("new")}><Plus /> Create a brand kit</Button> : undefined} className="min-h-72 justify-center" />
      ) : (
        <>
          <div className="mb-3 flex items-center justify-between">
            <p className="text-muted-foreground text-xs">The default kit is applied to new projects. Use more than one for sub-brands or clients.</p>
            {canEdit && <Button variant="outline" onClick={() => setEditing("new")}><Plus /> New brand kit</Button>}
          </div>
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {kits.map((k) => <BrandKitCard key={k.id} kit={k} onEdit={canEdit ? () => setEditing(k) : undefined} />)}
          </ul>
        </>
      )}
      {editing && <BrandKitDialog kit={editing === "new" ? null : editing} assets={assets} onClose={() => setEditing(null)} />}
    </div>
  );
}

// Images ----------------------------------------------------------------------------

function ImagesTab({ assets, canEdit }: { assets: ClientAsset[]; canEdit: boolean }) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [kind, setKind] = useState<AssetKind>("screenshot");
  const [filter, setFilter] = useState<"all" | AssetKind>("all");
  const [busy, setBusy] = useState(false);
  const shown = assets.filter((a) => filter === "all" || a.kind === filter);
  const upload = async (files: FileList | null) => {
    if (!files?.length) return;
    setBusy(true);
    let ok = 0;
    for (const file of Array.from(files).slice(0, 12)) {
      const result = await uploadAsset(file, kind);
      if (result.ok) ok += 1;
      else toast.error(result.error);
    }
    setBusy(false);
    if (ok) toast.success(ok === 1 ? "Image added" : `${ok} images added`);
    if (input.current) input.current.value = "";
    router.refresh();
  };
  return (
    <div className="space-y-5">
      {canEdit && (
        <div className="panel flex flex-wrap items-end gap-3 p-4">
          <div className="min-w-56 flex-1">
            <p className="text-[0.8125rem] font-medium">Add images</p>
            <p className="text-muted-foreground mt-0.5 text-xs">{ASSET_KINDS.find((k) => k.id === kind)?.hint} PNG, JPEG or WebP, up to 12 MB. Location data and other metadata are removed.</p>
          </div>
          <AppSelect aria-label="What are these images?" value={kind} onChange={(v) => setKind(v as AssetKind)} className="w-52" options={ASSET_KINDS.map((k) => ({ value: k.id, label: k.label }))} />
          <input ref={input} type="file" accept="image/png,image/jpeg,image/webp" multiple className="sr-only" onChange={(e) => upload(e.target.files)} aria-label="Choose images" />
          <Button onClick={() => input.current?.click()} disabled={busy}><ImagePlus /> {busy ? "Uploading…" : "Upload"}</Button>
        </div>
      )}
      <div className="flex flex-wrap gap-1">
        {(["all", "screenshot", "logo", "photo", "inspiration", "generated"] as const).map((k) => (
          <button key={k} onClick={() => setFilter(k)} aria-pressed={filter === k} className={cn("rounded-lg px-2.5 py-1 text-xs transition-colors", filter === k ? "bg-secondary" : "text-muted-foreground hover:text-foreground")}>
            {k === "all" ? "All" : kindLabel(k)} <span className="text-muted-foreground tabular-nums">{k === "all" ? assets.length : assets.filter((a) => a.kind === k).length}</span>
          </button>
        ))}
      </div>
      {shown.length === 0 ? (
        <EmptyState icon={Images} title="No images here yet" body="Upload real screenshots of your product: carousels only ever show your product through images you provide." className="min-h-60 justify-center" />
      ) : (
        <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
          {shown.map((a) => <AssetCard key={a.id} asset={a} canEdit={canEdit} />)}
        </ul>
      )}
    </div>
  );
}

function AssetCard({ asset, canEdit }: { asset: ClientAsset; canEdit: boolean }) {
  const router = useRouter();
  const [description, setDescription] = useState(asset.description);
  const [confirm, setConfirm] = useState(false);
  const analyze = useWorkflow("creative_style");
  const analysis = (analyze.result?.output as StyleAnalysis | undefined) ?? asset.analysis;
  return (
    <li className="panel overflow-hidden">
      <div className="bg-muted relative aspect-square">
        <AssetImage id={asset.id} alt={asset.description || asset.name} className="size-full" />
        <span className={cn("absolute top-2 left-2 rounded-md px-1.5 py-0.5 text-[0.625rem] font-medium", asset.kind === "inspiration" ? "bg-slate-soft text-slate-ink" : asset.kind === "generated" ? "bg-amber-soft text-amber-ink" : "bg-background/85 backdrop-blur")}>
          {kindLabel(asset.kind)}
        </span>
      </div>
      <div className="space-y-2 p-3">
        <div className="flex items-center justify-between gap-2">
          <span className="text-muted-foreground font-mono text-[0.625rem]">{asset.width}×{asset.height}</span>
          <span className="flex gap-0.5">{asset.palette.slice(0, 6).map((c) => <span key={c} title={c} className="size-3 rounded-full border" style={{ background: c }} />)}</span>
        </div>
        {asset.kind === "generated" && <p className="text-muted-foreground line-clamp-2 text-[0.6875rem]">Generated by {asset.generation?.provider ?? "an image model"}. Not a photo of anything real.</p>}
        {asset.kind === "inspiration" && <p className="text-muted-foreground text-[0.6875rem] leading-snug">Style reference only. It&apos;s never placed on your slides, and claims in it aren&apos;t treated as yours.</p>}
        {canEdit && asset.kind !== "generated" && (
          <Textarea
            aria-label="Describe this image"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            onBlur={async () => { if (description !== asset.description) await toastAction(describeCreativeAsset(asset.id, description), "Saved"); }}
            placeholder={asset.kind === "screenshot" ? "What this screen shows, e.g. 'The invoice list with overdue items'" : "A short description"}
            className="min-h-14 text-xs"
          />
        )}
        {asset.kind === "inspiration" && (
          <div className="space-y-2">
            {analysis && !analysis.is_fallback ? (
              <dl className="space-y-1 text-[0.6875rem] leading-snug">
                {([["Type", analysis.typography], ["Layout", analysis.layout], ["Hook", analysis.hook_style], ["Story", analysis.storytelling]] as const).map(([k, v]) => (
                  <div key={k}><dt className="text-muted-foreground inline">{k}: </dt><dd className="inline">{v}</dd></div>
                ))}
                {analysis.third_party_claims.length > 0 && <p className="text-muted-foreground">Their claims, not yours: {analysis.third_party_claims.join("; ")}</p>}
              </dl>
            ) : analysis?.is_fallback ? (
              <p className="text-muted-foreground text-[0.6875rem]">Colors measured from the image. Style analysis needs AI, which isn&apos;t configured on this server.</p>
            ) : null}
            {canEdit && (!analysis || analysis.is_fallback) && (
              <Button size="sm" variant="outline" disabled={analyze.status === "running"} onClick={async () => { const r = await analyze.run({ assetId: asset.id }); if (r) router.refresh(); }}>
                <Sparkles /> {analyze.status === "running" ? "Looking…" : "Analyze style"}
              </Button>
            )}
            {analyze.error && <ErrorNote message={analyze.error} code={analyze.errorCode} />}
          </div>
        )}
        {canEdit && (
          <button onClick={() => setConfirm(true)} className="text-muted-foreground hover:text-destructive flex items-center gap-1 text-[0.6875rem]"><Trash2 className="size-3" /> Delete</button>
        )}
      </div>
      <ConfirmDialog open={confirm} onOpenChange={setConfirm} title="Delete this image?" body="It's removed from storage. Slides that use it will show an empty placeholder until you replace it." onConfirm={async () => { await toastAction(deleteCreativeAsset(asset.id), "Deleted"); router.refresh(); }} />
    </li>
  );
}

// Ideas -----------------------------------------------------------------------------

function IdeasTab() {
  const [category, setCategory] = useState("all");
  const ideas = FORMAT_IDEAS.filter((i) => category === "all" || i.categories.includes(category));
  return (
    <div className="space-y-5">
      <div className="bg-slate-soft text-slate-ink rounded-lg px-3.5 py-2.5 text-[0.8125rem] leading-snug" role="note">
        <strong className="font-medium">These are structures that are clear to follow, not trend data.</strong>{" "}
        {TREND_SOURCES.length ? "" : "No trend source is connected, so Growth OS doesn't say what's trending or how formats perform."} When trend research is added, each idea will show its source and the date it was observed.
      </div>
      <div className="flex flex-wrap gap-1">
        {["all", ...IDEA_CATEGORIES].map((c) => (
          <button key={c} onClick={() => setCategory(c)} aria-pressed={category === c} className={cn("rounded-lg px-2.5 py-1 text-xs transition-colors", category === c ? "bg-secondary" : "text-muted-foreground hover:text-foreground")}>
            {c === "all" ? "Everything" : c}
          </button>
        ))}
      </div>
      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {ideas.map((idea) => (
          <li key={idea.id} className="panel flex flex-col p-4">
            <p className="font-display text-base font-semibold tracking-tight">{idea.name}</p>
            <p className="text-muted-foreground mt-1 text-[0.8125rem] leading-relaxed">{idea.summary}</p>
            <p className="mt-3 font-mono text-[0.6875rem] leading-relaxed">Hook pattern: {idea.hookPattern}</p>
            <ol className="mt-3 flex flex-wrap gap-1">
              {idea.structure.map((s, i) => (
                <li key={i} title={s.purpose} className="bg-muted rounded-md px-1.5 py-0.5 text-[0.6875rem]">{i + 1}. {s.purpose}</li>
              ))}
            </ol>
            <p className="text-muted-foreground mt-3 text-[0.6875rem]">{idea.categories.join(" · ")}</p>
            <Link href={`/app/creative/new?idea=${idea.id}`} className={cn(buttonVariants({ variant: "outline", size: "sm" }), "mt-4 self-start")}>Use this format</Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
