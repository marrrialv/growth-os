import { readFileSync } from "node:fs";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { describe, expect, it } from "vitest";
import { VIEWS, toMarkdown } from "@/lib/ai/views";
import { WORKFLOWS } from "@/lib/ai/registry";
import type { RunEnv } from "@/lib/ai/types";
import type { BusinessProfile, Competitor } from "@/lib/domain";
import { extractFacts, type SiteFacts } from "@/lib/web/inspect";
import { checkUpload } from "@/lib/uploads";
import { buildSeries, goalProgress } from "@/lib/analytics";
import { WORKFLOW_CREDITS } from "@/lib/billing/plans";
import { composeSlides } from "@/lib/creative/layout";
import { DEFAULT_COLORS, type Concept, type CreativeProject } from "@/lib/creative/types";

const HTML = `<!doctype html><html lang="en"><head><title>Fern House shelving</title><meta name="description" content="Modular shelves"><meta name="viewport" content="width=device-width"></head>
<body><nav><a href="/shop">Shop</a><a href="/pricing">Pricing</a></nav><h1>Modular shelving systems</h1><h2>Why us</h2>
<a href="/start">Get started</a><button>Book a demo</button><p>Trusted by makers. From $49 / month. Money-back guarantee.</p><img src="a.png"><script>var hidden="ignore me";</script></body></html>`;

const site: SiteFacts = { fetchedAt: "2026-01-01T00:00:00Z", home: extractFacts(HTML, "https://fern.example/"), extraPages: [] };

const business = {
  id: "b", workspace_id: "w", name: "Fern House", website_url: "https://fern.example", business_model: "ecommerce", description: "Shelves", products: "Shelves",
  target_audience: "Small-space renters", main_goal: "More orders", stage: "early", marketing_experience: "beginner", challenges: [], performance_notes: "", model_answers: {}, positioning: "", ai_summary: null, next_action: null, updated_at: "",
} as BusinessProfile;

const env = { db: {} as RunEnv["db"], workspaceId: "w", userId: "u", business, plan: "agency" } as RunEnv;
const competitor = { id: "c", name: "Rival", website_url: "https://rival.example", notes: "", page_data: null, analysis: null, analyzed_at: null, is_fallback: false, created_at: "" } as Competitor;

const shotAsset = { id: "11111111-1111-4111-8111-111111111111", kind: "screenshot", name: "Dashboard", width: 1200, height: 2400, palette: ["#ffffff"], description: "The invoice list", analysis: null, storage_path: "w/creative/a.png" };
const concept: Concept = { title: "Problem then fix", hook: "Late invoices are a reminder problem", audience: "Freelancers", objective: "Product awareness", angle: "Pain first", slide_count: 5, visual_direction: "Bold", theme: "brand-bold", cta: "Try it", why: "Specific" };
const colors = { ...DEFAULT_COLORS };
const compose = { colors, logoAssetId: null, handle: "fern.example" };
const slides = composeSlides([{ role: "hook", layout: "cover", content: { kicker: "", headline: "Hook", body: "", bullets: [], cta: "", imageAssetId: "" } }, { role: "cta", layout: "cta", content: { kicker: "", headline: "Try it", body: "", bullets: [], cta: "Start", imageAssetId: "" } }], { format: "ig_portrait", theme: "brand-bold", colors, brand: compose, assets: {} });
const project = { id: "p", name: "P", source: "business", objective: "product_awareness", format: "ig_portrait", brand_kit_id: null, campaign_id: null, recommendation_id: null, brief: { idea: "Show invoice reminders", productDetails: "", urls: [], screenshotIds: [shotAsset.id], inspirationIds: [], formatIdeaId: "problem-solution", slideCount: null, competitorNotes: "" }, concepts: [concept], concept, theme: "brand-bold", slides, caption: "", hashtags: [], thumbnail: "", version: 1, status: "draft", is_fallback: false, favorite: false, created_at: "", updated_at: "" } as CreativeProject;
const brand = { kit: null, compose, colors, fonts: { heading: "bricolage", body: "geist" }, voice: "", guidelines: "" };
const loaded = { project, brand, assets: [shotAsset], recommendation: null };

const cases: Record<string, [unknown, unknown]> = {
  creative_style: [{ assetId: shotAsset.id }, { asset: { ...shotAsset, kind: "inspiration" }, image: { mediaType: "image/jpeg", data: "" } }],
  creative_concepts: [{ projectId: "00000000-0000-4000-8000-000000000000" }, loaded],
  creative_slides: [{ projectId: "00000000-0000-4000-8000-000000000000", conceptIndex: 0, slideCount: 0 }, { ...loaded, concept, images: [] }],
  creative_edit: [{ projectId: "00000000-0000-4000-8000-000000000000", slideId: slides[0].id, instruction: "make the headline bigger", selectedLayerId: null, mode: "edit" }, { ...loaded, slide: slides[0], index: 0 }],
  business_summary: [{}, undefined],
  website_audit: [{ url: "https://fern.example" }, site],
  marketing_generate: [{ assetType: "social_posts" }, undefined],
  content_plan: [{ platforms: ["Instagram", "TikTok"], postsPerWeek: 5, canMake: ["No face on camera"] }, undefined],
  launch_path: [{ status: "idea" }, undefined],
  strategist_chat: [{ threadId: null, message: "What now?" }, { threadId: "t", history: [] }],
  pricing_advisor: [{ mode: "review" }, site],
  retention_optimizer: [{ mode: "welcome" }, null],
  conversion_studio: [{ mode: "analyze" }, site],
  competitor_analyze: [{ competitorId: "00000000-0000-4000-8000-000000000000" }, { competitor, site }],
  competitor_compare: [{ competitorIds: ["00000000-0000-4000-8000-000000000000"] }, [{ ...competitor, analysis: { pricing: { finding: "$10", status: "observed", source: "x" } } }]],
  growth_plan: [{ horizon: 30 }, undefined],
  analytics_summary: [{}, undefined],
};

describe("every workflow", () => {
  it("has a test case", () => expect(Object.keys(cases).sort()).toEqual(Object.keys(WORKFLOWS).sort()));

  for (const [id, workflow] of Object.entries(WORKFLOWS)) {
    describe(id, () => {
      const [rawInput, extra] = cases[id];
      const input = workflow.input.parse(rawInput);

      it("produces an API-compatible output schema", () => {
        const { schema } = zodOutputFormat(workflow.output as never) as unknown as { schema: Record<string, unknown> };
        expect(schema.type).toBe("object");
        expect(schema.additionalProperties).toBe(false);
        const walk = (node: unknown) => {
          if (Array.isArray(node)) return node.forEach(walk);
          if (node && typeof node === "object") {
            const obj = node as Record<string, unknown>;
            if (obj.type === "object") {
              expect(obj.additionalProperties).toBe(false);
              expect(Object.keys(obj.properties as object).sort()).toEqual([...(obj.required as string[])].sort());
            }
            Object.values(obj).forEach(walk);
          }
        };
        walk(schema);
      });

      it("has a fallback that satisfies its schema and a prompt that builds", () => {
        const output = workflow.output.parse(workflow.fallback(input, extra, env));
        expect(output).toBeTruthy();
        expect(typeof workflow.prompt(input, extra)).toBe("string");
        expect(workflow.stages.length).toBeGreaterThan(1);
        expect(workflow.credits).toBeGreaterThan(0);
      });

      if (VIEWS[id]) {
        it("exports its fallback to Markdown", () => {
          const output = workflow.output.parse(workflow.fallback(input, extra, env)) as Record<string, unknown>;
          expect(toMarkdown("T", VIEWS[id], output)).toContain("# T");
        });
      }
    });
  }

  it("never places website text outside the untrusted-data wrapper", () => {
    const prompt = WORKFLOWS.website_audit.prompt({ url: "https://fern.example" }, site);
    const inside = prompt.slice(prompt.indexOf("<website_data"), prompt.indexOf("</website_data>"));
    expect(inside).toContain("Modular shelving systems");
    expect(prompt.replace(inside, "")).not.toContain("Modular shelving systems");
  });

  it("preview audits contain only observed facts as verified findings", () => {
    const output = WORKFLOWS.website_audit.fallback({ url: "x" }, site, env);
    expect(output.verified_observations.find((o: { area: string }) => o.area === "Main headline").observation).toContain("Modular shelving systems");
    expect(output.recommendations.every((r: { why: string }) => /observed directly/.test(r.why))).toBe(true);
  });
});

describe("extractFacts", () => {
  const f = site.home;
  it("reads page facts", () => {
    expect(f.title).toBe("Fern House shelving");
    expect(f.h1).toEqual(["Modular shelving systems"]);
    expect(f.ctas).toEqual(expect.arrayContaining(["Get started", "Book a demo"]));
    expect(f.pricingMentions[0]).toContain("$49");
    expect(f.pricingPageUrl).toBe("https://fern.example/pricing");
    expect(f.trustSignals.length).toBeGreaterThan(1);
    expect(f.imagesMissingAlt).toBe(1);
    expect(f.hasViewportMeta).toBe(true);
    expect(f.hasOpenGraph).toBe(false);
  });
  it("excludes scripts from text", () => expect(f.textExcerpt).not.toContain("ignore me"));
  it("ignores pricing links to other sites", () => {
    expect(extractFacts('<a href="https://other.example/pricing">Pricing</a><p>x</p>', "https://fern.example/").pricingPageUrl).toBe("");
  });
});

describe("checkUpload", () => {
  it("accepts text and extracts an excerpt", () => {
    const r = checkUpload("notes.md", Buffer.from("# Hello"));
    expect(r.ok && r.excerpt).toBe("# Hello");
  });
  it("rejects disallowed types", () => expect(checkUpload("evil.exe", Buffer.from("MZ")).ok).toBe(false));
  it("rejects HTML, which could carry script", () => expect(checkUpload("page.html", Buffer.from("<script>")).ok).toBe(false));
  it("rejects a spoofed PDF", () => expect(checkUpload("fake.pdf", Buffer.from("<script>alert(1)</script>")).ok).toBe(false));
  it("accepts a real PDF header", () => expect(checkUpload("real.pdf", Buffer.from("%PDF-1.7 ...")).ok).toBe(true));
  it("rejects binary pretending to be text", () => expect(checkUpload("x.txt", Buffer.from([0x00, 0x01])).ok).toBe(false));
  it("rejects oversized files", () => expect(checkUpload("big.txt", Buffer.alloc(11 * 1024 * 1024, 97)).ok).toBe(false));
  it("sanitizes names", () => {
    const r = checkUpload("../../etc/pa ss.txt", Buffer.from("x"));
    expect(r.ok && r.safeName).not.toContain("/");
  });
});

describe("analytics calculations", () => {
  const metric = { id: "m", key: "churn", label: "Churn", unit: "percent" as const, higher_is_better: false, is_demo: false, source: "manual", is_custom: false, description: "", alert_below: null, alert_above: null };
  const snap = (date: string, value: number) => ({ id: date, metric_id: "m", period_date: date, value, note: "", is_demo: false, source: "manual", created_at: date });

  it("sorts points and calculates change against the previous period", () => {
    const [s] = buildSeries([metric], [snap("2026-02-01", 5), snap("2026-01-01", 4)]);
    expect(s.latest).toBe(5);
    expect(s.previous).toBe(4);
    expect(s.change).toBe(25);
  });
  it("treats a rise in a lower-is-better metric as getting worse", () => {
    expect(buildSeries([metric], [snap("2026-01-01", 4), snap("2026-02-01", 5)])[0].improving).toBe(false);
  });
  it("has no change without a prior period, or from a zero base", () => {
    expect(buildSeries([metric], [snap("2026-01-01", 4)])[0].change).toBeNull();
    expect(buildSeries([metric], [snap("2026-01-01", 0), snap("2026-02-01", 4)])[0].change).toBeNull();
  });
  it("computes goal progress from the first value toward the target, in both directions", () => {
    const series = buildSeries([metric], [snap("2026-01-01", 10), snap("2026-02-01", 7)]);
    const [p] = goalProgress([{ id: "g", title: "Lower churn", description: "", metric_id: "m", target_value: 4, target_date: null, status: "active" }], series);
    expect(p.percent).toBe(50);
  });
});

describe("public credit list", () => {
  it("matches the workflow definitions", () => {
    const listed = Object.fromEntries(WORKFLOW_CREDITS.map((w) => [w.id, w.credits]));
    const real = Object.fromEntries(Object.values(WORKFLOWS).map((w) => [w.id, w.credits]));
    expect(listed).toEqual(real);
  });
});

describe("logo cloud claims", () => {
  it("only names formats that Marketing Studio really offers", async () => {
    const { ASSET_TYPES, PLATFORMS } = await import("@/lib/ai/catalog");
    const source = readFileSync("src/components/marketing/sections/logo-cloud.tsx", "utf8");
    const labels = [...source.matchAll(/label: "([^"]+)"/g)].map((m) => m[1]);
    const formats: string[] = ASSET_TYPES.map((a) => a.label);
    const aliases: Record<string, string> = { "Social posts": "Social media posts", "Video scripts": "Video script", "Email sequences": "Email sequence", Newsletters: "Newsletter" };
    for (const label of labels) expect(formats).toContain(aliases[label] ?? label);
    for (const platform of ["Instagram", "TikTok", "Facebook", "X", "YouTube", "LinkedIn", "Pinterest", "Threads", "Snapchat", "Reddit", "Substack", "Shopify", "WordPress"]) {
      expect(PLATFORMS).toContain(platform);
    }
  });
});

describe("content plan", () => {
  const input = WORKFLOWS.content_plan.input.parse({ platforms: ["Instagram", "TikTok"], postsPerWeek: 5, canMake: ["No face on camera"] });
  const plan = WORKFLOWS.content_plan.fallback(input, undefined, env);

  it("creates the number of posts requested, on the chosen platforms", () => {
    expect(plan.posts).toHaveLength(5);
    expect(new Set(plan.posts.map((p: { platform: string }) => p.platform))).toEqual(new Set(["Instagram", "TikTok"]));
  });

  it("gives each post a point of view, structure, image direction, caption and to-do list", () => {
    for (const post of plan.posts) {
      expect(post.pov.perspective).toBeTruthy();
      expect(post.pov.how_to_do_it).toBeTruthy();
      expect(post.structure.length).toBeGreaterThan(1);
      expect(post.visuals.image_direction).toBeTruthy();
      expect(post.writing.caption).toBeTruthy();
      expect(post.checklist.length).toBeGreaterThan(2);
    }
  });

  it("doesn't ask camera-shy people to appear on camera", () => {
    const video = plan.posts.find((p: { format: string }) => p.format === "Short video");
    expect(video.pov.perspective).toMatch(/over-the-shoulder/i);
  });

  it("requires a platform", () => {
    expect(WORKFLOWS.content_plan.input.safeParse({ platforms: [] }).success).toBe(false);
  });
});

describe("launch path", () => {
  const path = WORKFLOWS.launch_path.fallback(WORKFLOWS.launch_path.input.parse({ status: "building" }), undefined, env);
  const steps = path.phases.flatMap((p: { steps: unknown[] }) => p.steps);

  it("gives every step exact actions and a clear finish line", () => {
    expect(steps.length).toBeGreaterThanOrEqual(6);
    for (const step of steps) {
      expect(step.exact_steps.length).toBeGreaterThan(1);
      expect(step.done_when).toBeTruthy();
      expect(step.explanation).toBeTruthy();
    }
  });

  it("schedules steps in order, and says what to ignore", () => {
    const due = steps.map((s: { due_in_days: number }) => s.due_in_days);
    expect(due).toEqual([...due].sort((a, b) => a - b));
    expect(path.ignore_for_now.length).toBeGreaterThan(1);
  });

  it("makes the launch path a beginner's first suggested step", () => {
    const summary = WORKFLOWS.business_summary.fallback({}, undefined, env);
    expect(summary.next_action.module).toBe("launch");
  });
});

describe("beginner guidance", () => {
  it("is part of the instructions every workflow receives", () => {
    for (const workflow of Object.values(WORKFLOWS)) expect(workflow.system).toMatch(/new to marketing/i);
  });
});

describe("homepage claims", () => {
  it("shows each workflow's real context, as the page says it does", async () => {
    const { WORKFLOWS: SHOWN } = await import("@/components/marketing/sections/context-terminal");
    const real = { strategist: "strategist_chat", marketing: "marketing_generate", pricing: "pricing_advisor", conversion: "conversion_studio", planner: "growth_plan" };
    for (const [label, id] of Object.entries(real)) {
      expect([...SHOWN[label]].sort(), label).toEqual([...WORKFLOWS[id].scopes].sort());
    }
  });
});
