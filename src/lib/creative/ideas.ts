import type { LayoutId, ObjectiveId, SlideRole } from "./types";

/**
 * A library of carousel formats: proven structures to start from. These are format ideas, not
 * trend data. Nothing here claims a format is trending or performing, because Growth OS has no
 * data source for that yet. See TREND_SOURCES below.
 */
export type FormatIdea = {
  id: string;
  name: string;
  summary: string;
  categories: string[];
  objectives: ObjectiveId[];
  hookPattern: string;
  structure: { role: SlideRole; layout: LayoutId; purpose: string }[];
};

export const IDEA_CATEGORIES = ["SaaS", "Apps", "Startups", "Technology", "Productivity", "Finance", "Education", "Health", "Ecommerce", "Business", "Lifestyle", "Creators"];

export const FORMAT_IDEAS: FormatIdea[] = [
  {
    id: "problem-solution",
    name: "Problem, then the fix",
    summary: "Name a frustration your audience feels, show why the usual answer fails, then show your product's way.",
    categories: ["SaaS", "Apps", "Startups", "Productivity", "Finance"],
    objectives: ["product_awareness", "website_traffic", "app_downloads"],
    hookPattern: "[Audience]: you don't have a [X] problem. You have a [Y] problem.",
    structure: [
      { role: "hook", layout: "cover", purpose: "Name the frustration in the audience's words" },
      { role: "problem", layout: "statement", purpose: "Why it keeps happening" },
      { role: "insight", layout: "statement", purpose: "The reframe" },
      { role: "how", layout: "screenshot", purpose: "How your product handles it" },
      { role: "cta", layout: "cta", purpose: "One clear next step" },
    ],
  },
  {
    id: "feature-spotlight",
    name: "Feature spotlight",
    summary: "One feature, shown for real: what it does, the moment it helps, and how to try it.",
    categories: ["SaaS", "Apps", "Technology"],
    objectives: ["product_awareness", "product_launch", "engagement"],
    hookPattern: "The [feature] most [audience] don't know exists",
    structure: [
      { role: "hook", layout: "cover", purpose: "The outcome the feature gives" },
      { role: "how", layout: "screenshot", purpose: "The feature itself" },
      { role: "point", layout: "numbered", purpose: "Step one" },
      { role: "point", layout: "numbered", purpose: "Step two" },
      { role: "cta", layout: "cta", purpose: "Try it" },
    ],
  },
  {
    id: "launch",
    name: "Launch announcement",
    summary: "Announce something new without sounding like a press release: why it exists, what changes, how to get it.",
    categories: ["SaaS", "Apps", "Startups", "Ecommerce", "Creators"],
    objectives: ["product_launch", "app_downloads", "sales"],
    hookPattern: "We built [thing] because [specific frustration]",
    structure: [
      { role: "hook", layout: "cover", purpose: "What's new, in one line" },
      { role: "problem", layout: "statement", purpose: "The reason it exists" },
      { role: "how", layout: "screenshot", purpose: "What it looks like" },
      { role: "point", layout: "list", purpose: "What you can do with it" },
      { role: "cta", layout: "cta", purpose: "Where to get it" },
    ],
  },
  {
    id: "mistakes",
    name: "Mistakes to avoid",
    summary: "Numbered mistakes your audience makes, each with the fix. Teaches first, sells last.",
    categories: ["Education", "Business", "Finance", "Health", "Productivity", "Creators"],
    objectives: ["education", "engagement", "brand_awareness"],
    hookPattern: "[Number] mistakes [audience] make with [topic]",
    structure: [
      { role: "hook", layout: "cover", purpose: "The promise of the list" },
      { role: "point", layout: "numbered", purpose: "Mistake one and its fix" },
      { role: "point", layout: "numbered", purpose: "Mistake two and its fix" },
      { role: "point", layout: "numbered", purpose: "Mistake three and its fix" },
      { role: "cta", layout: "cta", purpose: "Save or follow for more" },
    ],
  },
  {
    id: "old-vs-new",
    name: "The old way vs the new way",
    summary: "Side by side: how people do it today, and how it works with your product. Specific, not smug.",
    categories: ["SaaS", "Apps", "Productivity", "Technology", "Finance"],
    objectives: ["product_awareness", "sales", "website_traffic"],
    hookPattern: "How [task] used to work vs. now",
    structure: [
      { role: "hook", layout: "cover", purpose: "The task everyone recognizes" },
      { role: "comparison", layout: "comparison", purpose: "Before and after, point by point" },
      { role: "how", layout: "screenshot", purpose: "The new way, for real" },
      { role: "cta", layout: "cta", purpose: "Try the new way" },
    ],
  },
  {
    id: "how-to",
    name: "Step-by-step guide",
    summary: "A short tutorial people save: a clear result, then the steps to get it.",
    categories: ["Education", "Apps", "SaaS", "Productivity", "Lifestyle"],
    objectives: ["education", "engagement", "lead_generation"],
    hookPattern: "How to [result] in [number] steps",
    structure: [
      { role: "hook", layout: "cover", purpose: "The result" },
      { role: "point", layout: "numbered", purpose: "Step one" },
      { role: "point", layout: "numbered", purpose: "Step two" },
      { role: "point", layout: "numbered", purpose: "Step three" },
      { role: "cta", layout: "cta", purpose: "Save this, or get the full guide" },
    ],
  },
  {
    id: "build-in-public",
    name: "Build in public update",
    summary: "An honest update on what you shipped, what you learned, and what's next. Builds trust for new products.",
    categories: ["Startups", "SaaS", "Apps", "Creators"],
    objectives: ["community", "brand_awareness", "engagement"],
    hookPattern: "What we shipped this month, and what we got wrong",
    structure: [
      { role: "hook", layout: "cover", purpose: "The update in one line" },
      { role: "point", layout: "list", purpose: "What shipped" },
      { role: "insight", layout: "statement", purpose: "What you learned" },
      { role: "cta", layout: "cta", purpose: "Follow along or try it" },
    ],
  },
  {
    id: "myths",
    name: "Myth vs reality",
    summary: "Correct a common belief in your space, then show what's actually true and why it matters.",
    categories: ["Health", "Finance", "Education", "Business", "Technology"],
    objectives: ["education", "brand_awareness", "engagement"],
    hookPattern: "\"[Common belief].\" Not quite.",
    structure: [
      { role: "hook", layout: "cover", purpose: "The myth, stated plainly" },
      { role: "insight", layout: "statement", purpose: "What's actually true" },
      { role: "point", layout: "list", purpose: "Why it matters" },
      { role: "cta", layout: "cta", purpose: "Learn more" },
    ],
  },
  {
    id: "who-its-for",
    name: "Is this for you?",
    summary: "Help the right people recognize themselves, and the wrong ones move on. Good for niche products.",
    categories: ["SaaS", "Apps", "Ecommerce", "Creators", "Business"],
    objectives: ["product_awareness", "lead_generation", "sales"],
    hookPattern: "This is for you if [specific situation]",
    structure: [
      { role: "hook", layout: "cover", purpose: "Who it's for" },
      { role: "point", layout: "list", purpose: "Signs you'd benefit" },
      { role: "how", layout: "screenshot", purpose: "What you'd get" },
      { role: "cta", layout: "cta", purpose: "Start here" },
    ],
  },
];

/**
 * Where trend research would plug in. A source must report where its data came from and when,
 * and the inspiration page shows both. None are connected yet, so the page says so.
 */
export type TrendSignal = { title: string; description: string; source: string; observedAt: string; evidence: "observed" | "reported" };
export type TrendSource = { id: string; name: string; fetch: (category: string) => Promise<TrendSignal[]> };
export const TREND_SOURCES: TrendSource[] = [];
