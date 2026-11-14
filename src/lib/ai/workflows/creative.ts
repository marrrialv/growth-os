import "server-only";
import { z } from "zod";
import { applyLayerChanges, ruleBasedEdit, type SlideEdit } from "@/lib/creative/edit";
import { FORMATS } from "@/lib/creative/formats";
import { FORMAT_IDEAS } from "@/lib/creative/ideas";
import { composeSlide, composeSlides, type ComposeInput } from "@/lib/creative/layout";
import { assetInfo, brandBundle, imageForModel, loadAssets, loadProject, maybeGenerateBackground, type BrandBundle } from "@/lib/creative/server";
import { OBJECTIVES, emptyContent, type Concept, type CreativeAsset, type CreativeProject, type LayoutId, type Slide, type SlideRole, type StyleAnalysis, type ThemeId } from "@/lib/creative/types";
import { PLANS } from "@/lib/billing/plans";
import type { RecommendationRow } from "@/lib/domain";
import { BASE_RULES, describe } from "../shared";
import { defineWorkflow, WorkflowError, type RunEnv } from "../types";

const THEME_IDS = ["brand-bold", "light-editorial", "dark-premium", "gradient-pop", "minimal-mono"] as const;
const LAYOUT_IDS = ["cover", "statement", "numbered", "list", "screenshot", "split", "comparison", "cta"] as const;
const ROLE_IDS = ["hook", "problem", "insight", "point", "how", "proof", "comparison", "cta"] as const;

const CREATIVE_RULES = `
Creative rules for social carousels and slideshows:
- Write for one specific reader. Use their words and their situation, not marketing language. No "unlock", "elevate", "game-changer", "revolutionize", "seamless", "in today's fast-paced world".
- A hook makes a specific promise or names a specific tension. Never a question that could be about any product.
- One idea per slide. Headlines short enough to read in two seconds on a phone. Body text optional and brief.
- Facts about the business come only from the business context and the details supplied. Never invent statistics, results, customer quotes, reviews, awards, user counts, prices or features. If a slide needs one, write around it.
- Reference images are inspiration for style and structure only. Claims and features shown in them belong to someone else and must never be described as this business's.
- Competitor material describes competitors, never this business.`;

type Template = { theme: ThemeId; design: { layouts: { role: SlideRole; layout: LayoutId }[] } };
type Loaded = { project: CreativeProject; brand: BrandBundle; assets: (CreativeAsset & { storage_path: string })[]; recommendation: RecommendationRow | null; template?: Template | null };

async function loadAll(projectId: string, env: RunEnv): Promise<Loaded> {
  const project = await loadProject(env.db, env.workspaceId, projectId);
  if (!project) throw new WorkflowError("That project wasn't found in this workspace.", "invalid_input");
  const brand = await brandBundle(env.db, env.workspaceId, project.brand_kit_id, env.business);
  const ids = [...project.brief.screenshotIds, ...project.brief.inspirationIds, ...(brand.kit?.logo_asset_id ? [brand.kit.logo_asset_id] : [])];
  const assets = await loadAssets(env.db, env.workspaceId, ids);
  const recommendation = project.recommendation_id ? await env.db.one<RecommendationRow>("recommendations", { id: project.recommendation_id, workspace_id: env.workspaceId }) : null;
  const template = project.brief.templateId ? await env.db.one<Template>("creative_templates", { id: project.brief.templateId, workspace_id: env.workspaceId }) : null;
  return { project, brand, assets, recommendation, template };
}

/** The brief, written so the model can't confuse the user's facts with borrowed style. */
function briefText(loaded: Loaded) {
  const { project, brand, assets, recommendation } = loaded;
  const objective = OBJECTIVES.find((o) => o.id === project.objective)?.label ?? project.objective;
  const format = FORMATS[project.format as keyof typeof FORMATS];
  const idea = FORMAT_IDEAS.find((f) => f.id === project.brief.formatIdeaId);
  const shots = assets.filter((a) => a.kind === "screenshot");
  const refs = assets.filter((a) => a.kind === "inspiration" && a.analysis);
  return [
    `## What to make\nObjective: ${objective}\nPlatform: ${format.label} (${format.width}x${format.height})`,
    project.brief.idea && `Idea from the owner: ${project.brief.idea}`,
    project.brief.productDetails && `Product details from the owner (true facts about this business): ${project.brief.productDetails}`,
    project.brief.urls.length ? `Links the owner mentioned: ${project.brief.urls.join(", ")}` : null,
    recommendation && `This comes from a recommendation already saved for the business: "${recommendation.title}". ${recommendation.what} Why: ${recommendation.why}`,
    idea && `Starting format: ${idea.name}. ${idea.summary} Typical structure: ${idea.structure.map((s) => `${s.role} (${s.purpose})`).join(" → ")}. Hook pattern to adapt, not copy: ${idea.hookPattern}`,
    `## Brand\nVisual style: ${brand.kit?.visual_style ?? "not set"}. Image preference: ${brand.kit?.image_pref ?? "screenshots"}. Background preference: ${brand.kit?.background_pref ?? "solid"}.${brand.voice ? `\nVoice: ${brand.voice}` : ""}${brand.guidelines ? `\nGuidelines: ${brand.guidelines}` : ""}`,
    shots.length
      ? `## Real product screenshots available (id: description)\n${shots.map((s) => `- ${s.id}: ${s.description || s.name || "screenshot of the product"} (${s.width}x${s.height})`).join("\n")}`
      : "## Product screenshots\nNone uploaded. Don't plan slides that depend on showing the product's interface.",
    refs.length
      ? `## Style references (INSPIRATION ONLY: style and structure, not facts)\n${refs.map((r) => { const a = r.analysis as StyleAnalysis; return `- Typography: ${a.typography}. Composition: ${a.composition}. Layout: ${a.layout}. Hook style: ${a.hook_style}. Storytelling: ${a.storytelling}. Slide structure: ${a.slide_structure}.${a.third_party_claims.length ? ` Claims in the reference that belong to someone else and must not be used: ${a.third_party_claims.join("; ")}.` : ""}`; }).join("\n")}`
      : null,
    loaded.template && `## Saved design to follow
Use this slide structure and these layouts in order: ${loaded.template.design.layouts.map((l) => `${l.role} (${l.layout})`).join(" → ")}.`,
    project.brief.competitorNotes && `## Competitor observations (about competitors, not this business)\n${project.brief.competitorNotes}`,
  ].filter(Boolean).join("\n\n");
}

// Reference analysis ----------------------------------------------------------------

const StyleOutput = z.object({
  palette: z.array(z.string()).describe("Dominant colors as hex codes"),
  typography: z.string(),
  composition: z.string(),
  layout: z.string(),
  image_treatment: z.string(),
  slide_structure: z.string(),
  hook_style: z.string(),
  storytelling: z.string(),
  third_party_claims: z.array(z.string()).describe("Product claims, features, prices or results visible in the image. They belong to whoever made it."),
});

export const creativeStyle = defineWorkflow<{ assetId: string }, z.infer<typeof StyleOutput>, { asset: CreativeAsset & { storage_path: string }; image: { mediaType: "image/jpeg"; data: string } }>({
  id: "creative_style",
  label: "Reference analysis",
  module: "creative",
  credits: 1,
  feature: "creative_studio",
  effort: "low",
  maxTokens: 4000,
  scopes: [],
  stages: ["Looking at the reference", "Describing its style", "Saving"],
  input: z.object({ assetId: z.string().uuid() }),
  output: StyleOutput,
  system: `${BASE_RULES}

Task: Describe the visual style of a reference image (a social post, slide or design) so a designer could create something original in a similar spirit for a different brand.
- Describe style and structure in practical terms: type style and weight, case, how text is placed, colors, spacing, imagery, how the story unfolds across slides if visible.
- List any product claims, features, prices or results the image shows in third_party_claims. They belong to the image's owner.
- Describe, don't copy: no reproducing its exact text.`,
  prepare: async (input, env) => {
    const [asset] = await loadAssets(env.db, env.workspaceId, [input.assetId]);
    if (!asset || !["inspiration", "screenshot", "photo"].includes(asset.kind)) throw new WorkflowError("That image wasn't found.", "invalid_input");
    const image = await imageForModel(asset.storage_path);
    return { asset, image };
  },
  images: (_i, { image }) => [image],
  prompt: () => "Describe the style of this reference image.",
  fallback: (_i, { asset }) => ({
    palette: asset.palette,
    typography: "Not analyzed: AI isn't configured on this server.",
    composition: "Not analyzed.",
    layout: "Not analyzed.",
    image_treatment: "Not analyzed.",
    slide_structure: "Not analyzed.",
    hook_style: "Not analyzed.",
    storytelling: "Not analyzed.",
    third_party_claims: [],
  }),
  persist: async (output, input, { asset }, env) => {
    const analysis: StyleAnalysis = { ...output, palette: output.palette.length ? output.palette : asset.palette, is_fallback: env.isFallback };
    await env.db.update("creative_assets", { id: input.assetId, workspace_id: env.workspaceId }, { analysis });
    return { id: input.assetId, output: analysis };
  },
});

// Concepts --------------------------------------------------------------------------

const ConceptsOutput = z.object({
  concepts: z.array(z.object({
    title: z.string(),
    hook: z.string().describe("The exact opening line for slide one"),
    audience: z.string(),
    objective: z.string(),
    angle: z.string().describe("The storytelling angle"),
    slide_count: z.number().int(),
    visual_direction: z.string(),
    theme: z.enum(THEME_IDS),
    cta: z.string(),
    why: z.string().describe("One or two sentences on why this could work for this audience"),
  })),
});

export const creativeConcepts = defineWorkflow<{ projectId: string }, z.infer<typeof ConceptsOutput>, Loaded>({
  id: "creative_concepts",
  label: "Carousel concepts",
  module: "creative",
  credits: 2,
  feature: "creative_studio",
  effort: "medium",
  maxTokens: 8000,
  scopes: ["profile", "brand", "knowledge", "goals", "audit", "marketing"],
  stages: ["Reading your business and brand", "Thinking about your audience", "Writing concepts", "Saving"],
  input: z.object({ projectId: z.string().uuid() }),
  output: ConceptsOutput,
  system: `${BASE_RULES}
${CREATIVE_RULES}

Task: Propose 3 or 4 distinct creative concepts for one social carousel. They must differ in angle, not just wording: for example a pain-led story, a how-it-works walkthrough, a contrarian insight, an old-way-vs-new-way comparison.
- Each concept is tailored to this business model, product and audience, and to the stated objective.
- slide_count fits the platform: usually 5 to 8 for Instagram, 5 to 10 for TikTok.
- theme picks the visual treatment that suits the concept and brand: brand-bold, light-editorial, dark-premium, gradient-pop or minimal-mono.
- why explains briefly why it could work, as a judgment, never as a promised result.`,
  prepare: (input, env) => loadAll(input.projectId, env),
  prompt: (_i, loaded) => briefText(loaded),
  fallback: (_i, loaded, env) => ({ concepts: templateConcepts(loaded, env) }),
  persist: async (output, input, _l, env) => {
    const concepts = output.concepts.slice(0, 4).map((c) => ({ ...c, slide_count: Math.max(3, Math.min(12, c.slide_count)) }));
    await env.db.update("creative_projects", { id: input.projectId, workspace_id: env.workspaceId }, { concepts, is_fallback: env.isFallback });
    return { id: input.projectId, output: { concepts } };
  },
});

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

function templateConcepts({ project, assets }: Loaded, env: RunEnv): Concept[] {
  const b = describe(env.business);
  const objective = OBJECTIVES.find((o) => o.id === project.objective)?.label ?? "Product awareness";
  const hasShots = assets.some((a) => a.kind === "screenshot");
  return [
    { title: "The problem, then the fix", hook: cap(`${b.audience}: the hard part isn't what you think`), audience: b.audience, objective, angle: `Start from a frustration ${b.audience} recognize, then show how ${b.name} handles it.`, slide_count: 6, visual_direction: "Bold brand colors on the first and last slides, calm in between.", theme: "brand-bold", cta: "Try it free", why: "Template concept built from your profile. Add an AI key for concepts written for your audience." },
    { title: hasShots ? "See it working" : "How it works in 3 steps", hook: `How ${b.name} works, in under a minute`, audience: b.audience, objective, angle: `Walk through how ${b.name} works, step by step${hasShots ? ", using your real screenshots" : ""}.`, slide_count: 5, visual_direction: "Light, editorial and spacious, with your product front and center.", theme: "light-editorial", cta: "See how it works", why: "Template concept. Step-by-step posts are easy to follow and to save." },
    { title: "Old way vs new way", hook: "How this used to work vs. now", audience: b.audience, objective, angle: `Contrast the way ${b.audience} handle it today with the ${b.name} way.`, slide_count: 5, visual_direction: "Dark and premium, with one accent color.", theme: "dark-premium", cta: "Switch today", why: "Template concept. A clear contrast makes the benefit concrete." },
  ];
}

// Slides ----------------------------------------------------------------------------

const SlidesOutput = z.object({
  theme: z.enum(THEME_IDS),
  caption: z.string().describe("The post caption, ready to paste"),
  hashtags: z.array(z.string()),
  slides: z.array(z.object({
    role: z.enum(ROLE_IDS),
    layout: z.enum(LAYOUT_IDS),
    kicker: z.string().describe("A short label above the headline, or empty. For comparison slides: 'Left title | Right title'."),
    headline: z.string(),
    body: z.string().describe("One or two short sentences, or empty"),
    bullets: z.array(z.string()).describe("For list slides. For comparison slides, 'before | after' pairs."),
    cta: z.string().describe("Button text for the final slide, otherwise empty"),
    image_source: z.enum(["none", "screenshot", "generate"]),
    screenshot_id: z.string().describe("Id of a real screenshot from the brief when image_source is screenshot, otherwise empty"),
    image_prompt: z.string().describe("When image_source is generate: a description of an abstract or photographic background with no text or interfaces. Otherwise empty."),
  })),
});

type SlidesInput = { projectId: string; conceptIndex: number; slideCount: number };

export const creativeSlides = defineWorkflow<SlidesInput, z.infer<typeof SlidesOutput>, Loaded & { concept: Concept; images: { mediaType: "image/jpeg"; data: string }[] }>({
  id: "creative_slides",
  label: "Carousel slides",
  module: "creative",
  credits: 3,
  feature: "creative_studio",
  effort: "medium",
  maxTokens: 16000,
  scopes: ["profile", "brand", "knowledge", "goals", "audit", "marketing"],
  stages: ["Loading the concept and brand", "Writing each slide", "Laying out the design", "Saving your carousel"],
  input: z.object({ projectId: z.string().uuid(), conceptIndex: z.number().int().min(-1).max(5), slideCount: z.number().int().min(0).max(35) }),
  output: SlidesOutput,
  system: `${BASE_RULES}
${CREATIVE_RULES}

Task: Write a complete carousel from the chosen concept.
- Slide one opens with the concept's hook. The last slide is the call to action.
- The story progresses: each slide earns the next. No filler slides.
- Choose a layout per slide: cover (opening), statement (one strong line), numbered (a numbered point or step), list (3 to 5 short bullets), screenshot (shows a real product screenshot), split (text plus a real image), comparison (before | after pairs), cta (closing).
- Use screenshot or split only with a real screenshot id from the brief. Never describe or invent what the product's screen shows beyond what the owner said.
- Use image_source generate rarely, only where an abstract or photographic background helps the mood.
- Headlines under 12 words. Body under 25 words. Bullets under 10 words each.
- Write the caption in the brand's voice, with a clear next step. Use at most 5 relevant hashtags.`,
  prepare: async (input, env) => {
    const loaded = await loadAll(input.projectId, env);
    const concept = input.conceptIndex === -1 ? loaded.project.concept : loaded.project.concepts[input.conceptIndex];
    if (!concept) throw new WorkflowError("Choose a concept first.", "invalid_input");
    const shots = loaded.assets.filter((a) => a.kind === "screenshot").slice(0, 3);
    const images = await Promise.all(shots.map((s) => imageForModel(s.storage_path).catch(() => null)));
    return { ...loaded, concept, images: images.filter((x): x is NonNullable<typeof x> => Boolean(x)) };
  },
  images: (_i, { images }) => images,
  prompt: (input, loaded) => {
    const f = FORMATS[loaded.project.format as keyof typeof FORMATS];
    const count = input.slideCount || loaded.concept.slide_count;
    return [
      briefText(loaded),
      `## Chosen concept\n${JSON.stringify(loaded.concept, null, 2)}`,
      `Write exactly ${Math.max(f.minSlides, Math.min(f.maxSlides, count))} slides.`,
      loaded.images.length ? "The images attached are the product screenshots listed above, in order. Use them to describe the product accurately." : "",
    ].filter(Boolean).join("\n\n");
  },
  fallback: (input, loaded, env) => templateSlides(input, loaded, env),
  persist: async (output, input, loaded, env) => {
    const f = FORMATS[loaded.project.format as keyof typeof FORMATS];
    const shotIds = new Set(loaded.assets.filter((a) => a.kind === "screenshot").map((a) => a.id));
    const inputs: ComposeInput[] = [];
    const allAssets = [...loaded.assets];
    let generated = 0;
    for (const s of output.slides.slice(0, f.maxSlides)) {
      let backgroundAssetId: string | undefined;
      if (s.image_source === "generate" && generated < 3) {
        const asset = await maybeGenerateBackground(env.db, env.workspaceId, env.userId, s.image_prompt, loaded.project.format, PLANS[env.plan].creditsPerMonth);
        if (asset) {
          generated += 1;
          backgroundAssetId = asset.id;
          allAssets.push(asset);
        }
      }
      const imageAssetId = s.image_source === "screenshot" && shotIds.has(s.screenshot_id) ? s.screenshot_id : "";
      inputs.push({ role: s.role, layout: s.layout, backgroundAssetId, content: { kicker: s.kicker, headline: s.headline, body: s.body, bullets: s.bullets, cta: s.cta, imageAssetId } });
    }
    const theme = loaded.template?.theme ?? output.theme;
    const slides = composeSlides(inputs, { format: loaded.project.format, theme, colors: loaded.brand.colors, brand: loaded.brand.compose, assets: assetInfo(allAssets) });
    const version = loaded.project.version + 1;
    await env.db.update("creative_projects", { id: input.projectId, workspace_id: env.workspaceId }, {
      slides,
      theme,
      concept: loaded.concept,
      caption: output.caption,
      hashtags: output.hashtags.slice(0, 8).map((h) => (h.startsWith("#") ? h : `#${h}`).replace(/\s+/g, "")),
      version,
      is_fallback: env.isFallback,
    });
    await env.db.insert("creative_versions", { workspace_id: env.workspaceId, project_id: input.projectId, version, slides, note: input.conceptIndex === -1 ? "Regenerated the whole carousel" : `Generated from "${loaded.concept.title}"`, created_by: env.userId });
    return { id: input.projectId, href: `/app/creative/${input.projectId}`, output: { slides, generatedImages: generated, version, theme, caption: output.caption } };
  },
});

function templateSlides(input: SlidesInput, { project, concept, assets }: Loaded & { concept: Concept }, env: RunEnv): z.infer<typeof SlidesOutput> {
  const b = describe(env.business);
  const f = FORMATS[project.format as keyof typeof FORMATS];
  const shot = assets.find((a) => a.kind === "screenshot");
  const idea = FORMAT_IDEAS.find((x) => x.id === project.brief.formatIdeaId);
  const want = Math.max(f.minSlides, Math.min(8, input.slideCount || concept.slide_count));
  const middle = Math.max(1, want - 2);
  const points = [env.business.products, env.business.description, env.business.positioning, ...(env.business.challenges ?? [])].filter(Boolean).flatMap((t) => String(t).split(/[.\n;]+/)).map((s) => s.trim()).filter((s) => s.length > 6).slice(0, middle);
  const blank = { kicker: "", body: "", bullets: [] as string[], cta: "", image_source: "none" as const, screenshot_id: "", image_prompt: "" };
  const slides: z.infer<typeof SlidesOutput>["slides"] = [{ ...blank, role: "hook", layout: "cover", kicker: b.name, headline: concept.hook, body: `For ${b.audience}.` }];
  for (let i = 0; i < middle; i++) {
    const structure = idea?.structure[i + 1];
    if (i === 1 && shot) {
      slides.push({ ...blank, role: "how", layout: "screenshot", headline: `This is ${b.name}`, body: "[One sentence on what this screen lets people do]", image_source: "screenshot", screenshot_id: shot.id });
      continue;
    }
    slides.push({ ...blank, role: structure?.role ?? "point", layout: structure?.layout && structure.layout !== "screenshot" && structure.layout !== "cover" && structure.layout !== "cta" ? structure.layout : "numbered", headline: points[i] ? points[i].slice(0, 80) : `[Point ${i + 1}: something ${b.audience} care about]`, body: structure?.purpose ? `[${structure.purpose}]` : "" });
  }
  slides.push({ ...blank, role: "cta", layout: "cta", headline: `Ready to try ${b.name}?`, body: `[Who should take the next step, and what happens next]`, cta: concept.cta || "Learn more" });
  return { theme: concept.theme, caption: `[Your caption: what this post is about, for ${b.audience}, and the one thing to do next.]`, hashtags: [], slides };
}

// Edits -----------------------------------------------------------------------------

const EditOutput = z.object({
  summary: z.string().describe("One sentence saying what changed"),
  background: z.object({ type: z.enum(["keep", "solid", "gradient"]), color: z.string(), color2: z.string() }),
  layers: z.array(z.object({
    id: z.string(),
    text: z.string().describe("New text, or empty to keep"),
    font_size: z.number().describe("New size in pixels, or 0 to keep"),
    color: z.string().describe("New hex color, or empty to keep"),
    weight: z.number().describe("New weight, or 0 to keep"),
    align: z.enum(["", "left", "center", "right"]),
    x: z.number().describe("-1 to keep"),
    y: z.number().describe("-1 to keep"),
    w: z.number().describe("0 to keep"),
    h: z.number().describe("0 to keep"),
    remove: z.boolean(),
    asset_id: z.string().describe("For image layers: a different real asset id, or empty"),
  })),
  rewrite: z.object({
    enabled: z.boolean().describe("True only when the slide's content or layout should be rewritten from scratch"),
    layout: z.enum(["", ...LAYOUT_IDS]),
    kicker: z.string(),
    headline: z.string(),
    body: z.string(),
    bullets: z.array(z.string()),
    cta: z.string(),
  }),
});

type EditInput = { projectId: string; slideId: string; instruction: string; selectedLayerId: string | null; mode: "edit" | "regenerate" | "variation" };

export const creativeEdit = defineWorkflow<EditInput, z.infer<typeof EditOutput>, Loaded & { slide: Slide; index: number }>({
  id: "creative_edit",
  label: "Slide edit",
  module: "creative",
  credits: 1,
  feature: "creative_studio",
  effort: "low",
  maxTokens: 6000,
  scopes: ["profile", "brand"],
  stages: ["Reading the slide", "Making the change", "Saving"],
  input: z.object({ projectId: z.string().uuid(), slideId: z.string().min(1).max(80), instruction: z.string().trim().max(600).default(""), selectedLayerId: z.string().max(120).nullable().default(null), mode: z.enum(["edit", "regenerate", "variation"]).default("edit") }),
  output: EditOutput,
  system: `${BASE_RULES}
${CREATIVE_RULES}

Task: Change one slide of a carousel as instructed, and nothing else.
- Return only the layers you change, by id. Leave every other field at its "keep" value: empty text, 0 sizes, -1 positions, empty colors.
- Respect the instruction's scope: "make the headline larger" changes only the headline's font_size.
- For a full rewrite or a new variation, set rewrite.enabled and give the new content and layout.
- Only use asset ids that appear in the slide or the available assets list. Never invent one.
- Keep text readable: sizes of at least 34px, colors with strong contrast against the background.`,
  prepare: async (input, env) => {
    const loaded = await loadAll(input.projectId, env);
    const index = loaded.project.slides.findIndex((s) => s.id === input.slideId);
    if (index < 0) throw new WorkflowError("That slide wasn't found. Reload and try again.", "invalid_input");
    if (input.mode === "edit" && input.instruction.length < 2) throw new WorkflowError("Describe the change you want.", "invalid_input");
    return { ...loaded, slide: loaded.project.slides[index], index };
  },
  prompt: (input, { slide, assets, project, index }) => {
    const simple = slide.layers.map((l) => ({ id: l.id, name: l.name, kind: l.kind, ...(l.kind === "text" ? { text: l.text, font_size: l.size, color: l.color, weight: l.weight, align: l.align } : {}), ...(l.kind === "image" ? { asset_id: l.assetId } : {}), ...(l.kind === "shape" ? { color: l.color } : {}), x: Math.round(l.x), y: Math.round(l.y), w: Math.round(l.w), h: Math.round(l.h) }));
    const ask =
      input.mode === "regenerate" ? "Rewrite this slide with a fresher angle that still fits its place in the story. Set rewrite.enabled." :
      input.mode === "variation" ? `Create a different version of this slide: same purpose, new wording and a different suitable layout. Set rewrite.enabled.${input.instruction ? ` Direction: ${input.instruction}` : ""}` :
      `Instruction: ${input.instruction}${input.selectedLayerId ? `\nThe selected layer is ${input.selectedLayerId}; apply the change to it unless the instruction says otherwise.` : ""}`;
    return [
      `Slide ${index + 1} of ${project.slides.length}, role ${slide.role}, layout ${slide.layout}, canvas ${FORMATS[project.format as keyof typeof FORMATS].width}x${FORMATS[project.format as keyof typeof FORMATS].height}.`,
      `Background: ${JSON.stringify(slide.background)}`,
      `Layers: ${JSON.stringify(simple)}`,
      `Available real assets: ${assets.filter((a) => a.kind !== "inspiration").map((a) => `${a.id} (${a.kind}${a.description ? `: ${a.description}` : ""})`).join(", ") || "none"}`,
      ask,
    ].join("\n\n");
  },
  fallback: (input, { slide, assets }) => {
    const keep = { summary: "", background: { type: "keep" as const, color: "", color2: "" }, layers: [], rewrite: { enabled: false, layout: "" as const, kicker: "", headline: "", body: "", bullets: [], cta: "" } };
    if (input.mode !== "edit") {
      // Without AI, a variation tries the next suitable layout with the same words.
      const order = ["statement", "numbered", "list", "cover"] as const;
      const next = order[(order.indexOf(slide.layout as (typeof order)[number]) + 1) % order.length];
      return { ...keep, summary: "Tried a different layout with the same words. AI isn't configured, so the text wasn't rewritten.", rewrite: { enabled: true, layout: next, kicker: slide.content.kicker, headline: slide.content.headline, body: slide.content.body, bullets: slide.content.bullets, cta: slide.content.cta } };
    }
    const base = slide.background.type === "solid" ? slide.background.color : slide.background.type === "gradient" ? slide.background.from : slide.background.overlay;
    const rule = ruleBasedEdit(slide, input.instruction, { screenshotIds: assets.filter((a) => a.kind === "screenshot").map((a) => a.id), selectedLayerId: input.selectedLayerId, base, text: "#10160a" });
    return rule ?? { ...keep, summary: "This change needs AI, which isn't configured on this server. Edit the slide directly instead." };
  },
  persist: async (output, input, loaded, env) => {
    const { project, slide, index, brand, assets } = loaded;
    const info = assetInfo(assets);
    const valid = new Set(assets.filter((a) => a.kind !== "inspiration").map((a) => a.id));
    const edit = output as SlideEdit;
    let updated: Slide;
    const rewriteSlide = (id: string) => {
      const firstShot = assets.find((a) => a.kind === "screenshot")?.id ?? "";
      const layout = edit.rewrite.layout || slide.layout;
      const content = { ...emptyContent(), kicker: edit.rewrite.kicker, headline: edit.rewrite.headline || slide.content.headline, body: edit.rewrite.body, bullets: edit.rewrite.bullets, cta: edit.rewrite.cta, imageAssetId: layout === "screenshot" || layout === "split" ? (slide.content.imageAssetId || firstShot) : slide.content.imageAssetId };
      return composeSlide({ role: slide.role, layout, content, backgroundAssetId: slide.background.type === "image" ? slide.background.assetId : undefined }, { format: project.format, theme: project.theme, colors: brand.colors, brand: brand.compose, index, total: project.slides.length, assets: info, slideId: id });
    };
    const slides = [...project.slides];
    if (edit.rewrite.enabled && input.mode === "variation") {
      const variant = rewriteSlide(crypto.randomUUID());
      slides.splice(index + 1, 0, variant);
      updated = variant;
    } else if (edit.rewrite.enabled) {
      updated = rewriteSlide(slide.id);
      slides[index] = updated;
    } else {
      updated = applyLayerChanges(slide, edit, valid);
      slides[index] = updated;
    }
    const version = project.version + 1;
    await env.db.update("creative_projects", { id: project.id, workspace_id: env.workspaceId }, { slides, version });
    await env.db.insert("creative_versions", { workspace_id: env.workspaceId, project_id: project.id, version, slides, note: input.mode === "edit" ? `AI edit: ${input.instruction.slice(0, 120)}` : input.mode === "variation" ? "Added a variation" : `Regenerated slide ${index + 1}`, created_by: env.userId });
    return { id: project.id, output: { summary: edit.summary, slides, slideId: updated.id, version } };
  },
});
