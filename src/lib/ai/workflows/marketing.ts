import "server-only";
import { z } from "zod";
import { MarketingOutput } from "../schemas";
import { BASE_RULES, describe, saveAsset } from "../shared";
import { defineWorkflow, WorkflowError } from "../types";
import { ASSET_TYPES } from "../catalog";
import type { GeneratedAsset } from "@/lib/domain";

const Input = z.object({
  assetType: z.string().refine((id) => ASSET_TYPES.some((a) => a.id === id), "Unknown asset type"),
  objective: z.string().trim().max(500).default(""),
  audience: z.string().trim().max(500).default(""),
  platform: z.string().trim().max(120).default(""),
  tone: z.string().trim().max(120).default(""),
  format: z.string().trim().max(300).default(""),
  details: z.string().trim().max(4000).default(""),
  campaignId: z.string().uuid().nullable().default(null),
  refine: z.object({ previous: z.string().max(30000), instruction: z.string().trim().min(1).max(1000) }).nullable().default(null),
  /** When set, the result becomes a new version of this asset instead of a separate one. */
  assetId: z.string().uuid().nullable().default(null),
});

export const marketingGenerate = defineWorkflow({
  id: "marketing_generate",
  label: "Marketing generation",
  module: "marketing",
  credits: 2,
  feature: "marketing",
  effort: "medium",
  maxTokens: 16000,
  scopes: ["profile", "brand", "knowledge", "goals", "audit", "marketing", "documents"],
  stages: ["Loading your brand and audience context", "Drafting", "Saving to your library"],
  input: Input,
  output: MarketingOutput,
  system: `${BASE_RULES}

Task: Write marketing material a skilled marketer would be happy to ship with light edits.
- Use the business's real offer, audience and any audit findings. Reference real features only.
- Each item goes in pieces. label names it, such as "Post 1" or "Email 3: Objection handling". content is the finished copy, ready to paste. notes is one short line on the idea behind it, or empty.
- Never invent customer quotes, statistics, awards, discounts or results. If the copy needs one, use a clearly marked placeholder like [customer quote].
- Respect platform conventions and limits. Google Ads: headlines up to 30 characters, descriptions up to 90. Meta: primary text, headline, description.
- Assumptions you had to make go in assumptions.`,
  prepare: async (input, env) => {
    if (input.campaignId) {
      const campaign = await env.db.one("campaigns", { id: input.campaignId, workspace_id: env.workspaceId });
      if (!campaign) throw new WorkflowError("That campaign wasn't found in this workspace.", "invalid_input");
    }
  },
  prompt: (input) => {
    const asset = ASSET_TYPES.find((a) => a.id === input.assetType)!;
    const brief = [
      `Asset: ${asset.label}. ${asset.instruction}`,
      input.objective && `Objective: ${input.objective}`,
      input.audience && `Audience for this piece: ${input.audience}`,
      input.platform && `Platform: ${input.platform}`,
      input.tone && `Tone of voice: ${input.tone}`,
      input.format && `Format: ${input.format}`,
      input.details && `Campaign details: ${input.details}`,
    ].filter(Boolean).join("\n");
    if (input.refine) {
      return `${brief}\n\nHere is the current draft:\n${input.refine.previous}\n\nRevise it with this instruction: ${input.refine.instruction}\nReturn the complete revised output.`;
    }
    return brief;
  },
  fallback: (input, _e, { business }) => {
    const asset = ASSET_TYPES.find((a) => a.id === input.assetType)!;
    const b = describe(business);
    const audience = input.audience || b.audience;
    return {
      title: `${asset.label} for ${b.name} (template)`,
      pieces: [
        {
          label: `${asset.label}: outline`,
          content: `[Hook: name a problem ${audience} would recognize]\n\n[Connect it to ${b.offer}, using a specific detail from your own experience]\n\n[Call to action tied to: ${input.objective || b.goal}]`,
          notes: "A fill-in structure. Add an API key to get finished copy.",
        },
      ],
      rationale: "This is a template, not generated copy. It's built only from your saved business profile.",
      assumptions: ["No AI provider is configured, so nothing here was written or analyzed by a model."],
    };
  },
  persist: async (output, input, _e, env) => {
    if (input.assetId) {
      const current = await env.db.one<GeneratedAsset>("generated_assets", { id: input.assetId, workspace_id: env.workspaceId });
      if (current) {
        await env.db.insert("asset_versions", { asset_id: current.id, workspace_id: env.workspaceId, version: current.version, title: current.title, content: current.content, note: input.refine ? `Before: ${input.refine.instruction}` : "Before regenerating", created_by: env.userId });
        await env.db.update("generated_assets", { id: current.id, workspace_id: env.workspaceId }, { title: output.title, content: output, inputs: input, generation_id: env.generationId, version: current.version + 1, approval: "draft", is_fallback: env.isFallback });
        return { id: current.id, href: `/app/marketing?asset=${current.id}` };
      }
    }
    const id = await saveAsset(env.db, env, {
      module: "marketing",
      asset_type: input.assetType,
      title: output.title,
      content: output,
      inputs: input,
      campaign_id: input.campaignId,
    });
    return { id, href: `/app/marketing?asset=${id}` };
  },
});
