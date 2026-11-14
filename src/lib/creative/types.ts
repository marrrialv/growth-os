/**
 * Social Creative Studio data model. Client-safe.
 *
 * A slide keeps two things: `content` (what it says, written by AI or the user) and
 * `layers` (how it looks, composed by the layout engine and then freely edited). Keeping
 * content separate is what lets a design be re-laid-out for another platform instead of cropped.
 */

export type FormatId = "ig_portrait" | "ig_square" | "tiktok";
export type ThemeId = "brand-bold" | "light-editorial" | "dark-premium" | "gradient-pop" | "minimal-mono";
export type LayoutId = "cover" | "statement" | "numbered" | "list" | "screenshot" | "split" | "comparison" | "cta";
export type SlideRole = "hook" | "problem" | "insight" | "point" | "how" | "proof" | "comparison" | "cta";
export type ObjectiveId =
  | "brand_awareness" | "product_awareness" | "education" | "engagement" | "lead_generation"
  | "app_downloads" | "website_traffic" | "product_launch" | "sales" | "community";

export type Fill =
  | { type: "solid"; color: string }
  | { type: "gradient"; from: string; to: string; angle: number }
  | { type: "image"; assetId: string; overlay: string; overlayOpacity: number };

type LayerBase = { id: string; name: string; x: number; y: number; w: number; h: number; rotation: number; opacity: number };

export type TextLayer = LayerBase & {
  kind: "text";
  text: string;
  /** "heading" and "body" follow the brand kit. Any other value is a font id from the catalog. */
  font: string;
  size: number;
  weight: number;
  color: string;
  align: "left" | "center" | "right";
  lineHeight: number;
  letterSpacing: number;
  uppercase: boolean;
  /** Shrinks the size until the text fits its box, so long copy never overflows. */
  fit: boolean;
  /** Optional highlight behind the text, like a label or button. */
  background: { color: string; radius: number; padX: number; padY: number } | null;
};

export type ImageLayer = LayerBase & {
  kind: "image";
  assetId: string;
  fit: "cover" | "contain";
  radius: number;
  frame: "none" | "phone" | "browser" | "card";
  shadow: boolean;
};

export type ShapeLayer = LayerBase & {
  kind: "shape";
  shape: "rect" | "circle" | "pill" | "line";
  color: string;
  radius: number;
};

export type Layer = TextLayer | ImageLayer | ShapeLayer;

export type SlideContent = {
  kicker: string;
  headline: string;
  body: string;
  bullets: string[];
  cta: string;
  /** A real asset to show: a product screenshot, logo or photo. Empty when none. */
  imageAssetId: string;
};

export type Slide = {
  id: string;
  role: SlideRole;
  layout: LayoutId;
  content: SlideContent;
  background: Fill;
  layers: Layer[];
};

export type BrandColors = { primary: string; secondary: string; accent: string; background: string; text: string };

export type BrandKit = {
  id: string;
  name: string;
  logo_asset_id: string | null;
  colors: BrandColors;
  heading_font: string;
  body_font: string;
  visual_style: "bold" | "minimal" | "editorial" | "playful" | "premium" | "technical";
  background_pref: "solid" | "gradient" | "image" | "pattern";
  image_pref: "screenshots" | "photos" | "illustrations" | "none";
  guidelines: string;
  is_default: boolean;
};

export type AssetKind = "screenshot" | "inspiration" | "logo" | "photo" | "generated";

export type CreativeAsset = {
  id: string;
  kind: AssetKind;
  name: string;
  mime_type: string;
  width: number;
  height: number;
  palette: string[];
  description: string;
  analysis: StyleAnalysis | null;
  generation: { provider: string; prompt: string } | null;
  created_at: string;
};

/** What a reference image says about style. Facts about the product in it are kept apart, flagged as not the user's. */
export type StyleAnalysis = {
  palette: string[];
  typography: string;
  composition: string;
  layout: string;
  image_treatment: string;
  slide_structure: string;
  hook_style: string;
  storytelling: string;
  /** Claims or features visible in the reference. They belong to whoever made it, never to the user. */
  third_party_claims: string[];
  is_fallback: boolean;
};

export type Concept = {
  title: string;
  hook: string;
  audience: string;
  objective: string;
  angle: string;
  slide_count: number;
  visual_direction: string;
  theme: ThemeId;
  cta: string;
  why: string;
};

export type CreativeBrief = {
  idea: string;
  productDetails: string;
  urls: string[];
  screenshotIds: string[];
  inspirationIds: string[];
  formatIdeaId: string;
  slideCount: number | null;
  competitorNotes: string;
  /** A saved design to follow: its theme and the layout of each slide. */
  templateId?: string | null;
};

export type CreativeProject = {
  id: string;
  name: string;
  source: "business" | "inspiration" | "idea" | "format" | "recommendation";
  objective: ObjectiveId;
  format: FormatId;
  brand_kit_id: string | null;
  campaign_id: string | null;
  recommendation_id: string | null;
  brief: CreativeBrief;
  concepts: Concept[];
  concept: Concept | null;
  theme: ThemeId;
  slides: Slide[];
  caption: string;
  hashtags: string[];
  thumbnail: string;
  version: number;
  status: "draft" | "ready" | "archived";
  is_fallback: boolean;
  favorite: boolean;
  created_at: string;
  updated_at: string;
};

export const OBJECTIVES: { id: ObjectiveId; label: string; hint: string }[] = [
  { id: "product_awareness", label: "Product awareness", hint: "Show what it does and who it's for" },
  { id: "brand_awareness", label: "Brand awareness", hint: "Get remembered" },
  { id: "education", label: "Education", hint: "Teach something useful" },
  { id: "engagement", label: "Engagement", hint: "Start conversations" },
  { id: "product_launch", label: "Product launch", hint: "Announce something new" },
  { id: "app_downloads", label: "App downloads", hint: "Get installs" },
  { id: "website_traffic", label: "Website traffic", hint: "Send people to a page" },
  { id: "lead_generation", label: "Lead generation", hint: "Collect sign-ups or emails" },
  { id: "sales", label: "Sales and conversions", hint: "Ask for the purchase" },
  { id: "community", label: "Community building", hint: "Bring people together" },
];

export const THEMES: { id: ThemeId; label: string }[] = [
  { id: "brand-bold", label: "Bold brand" },
  { id: "light-editorial", label: "Light editorial" },
  { id: "dark-premium", label: "Dark premium" },
  { id: "gradient-pop", label: "Gradient pop" },
  { id: "minimal-mono", label: "Minimal" },
];

export const LAYOUTS: { id: LayoutId; label: string; needsImage?: boolean }[] = [
  { id: "cover", label: "Cover" },
  { id: "statement", label: "Statement" },
  { id: "numbered", label: "Numbered point" },
  { id: "list", label: "List" },
  { id: "screenshot", label: "Product screenshot", needsImage: true },
  { id: "split", label: "Text and image", needsImage: true },
  { id: "comparison", label: "Comparison" },
  { id: "cta", label: "Call to action" },
];

export const DEFAULT_COLORS: BrandColors = { primary: "#b8f24e", secondary: "#10160a", accent: "#ff8a3d", background: "#f6f4ee", text: "#10160a" };

export const emptyContent = (): SlideContent => ({ kicker: "", headline: "", body: "", bullets: [], cta: "", imageAssetId: "" });
