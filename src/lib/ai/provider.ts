import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import type { z } from "zod";
import { serverEnv } from "@/lib/env";
import { type Effort, WorkflowError } from "./types";

let client: Anthropic | null = null;
function getClient() {
  client ??= new Anthropic({ timeout: 5 * 60 * 1000, maxRetries: 2 });
  return client;
}

/** USD per million tokens. Used for internal cost tracking only. */
const PRICING: Record<string, { input: number; output: number; cacheRead: number; cacheWrite: number }> = {
  "claude-opus-5-5": { input: 4, output: 20, cacheRead: 0.2, cacheWrite: 5 },
  "claude-sonnet-5-5": { input: 2, output: 10, cacheRead: 0.2, cacheWrite: 2.5 },
  "claude-haiku-5-5": { input: 0.1, output: 0.5, cacheRead: 0.01, cacheWrite: 0.125 },
};

/** One model per workflow if wanted, such as AI_MODEL_MARKETING_GENERATE, otherwise AI_MODEL, otherwise the default. */
export function modelFor(workflowId: string) {
  return process.env[`AI_MODEL_${workflowId.toUpperCase()}`] || serverEnv().aiModel;
}

export type ModelUsage = {
  model: string;
  inputTokens: number;
  outputTokens: number;
  cacheReadTokens: number;
  cacheWriteTokens: number;
  costUsd: number;
};

export type ModelImage = { mediaType: "image/png" | "image/jpeg" | "image/gif" | "image/webp"; data: string };

export type ModelCall<O> = {
  model?: string;
  system: string;
  context: string;
  prompt: string;
  history?: Anthropic.Beta.Messages.BetaMessageParam[];
  /** Images sent before the prompt, such as a reference to analyze. Base64 PNG, JPEG, GIF or WebP. */
  images?: ModelImage[];
  effort: Effort;
  maxTokens: number;
  schema: z.ZodType<O>;
};

/** What any AI provider must do. To add one, implement this and add it to PROVIDERS; workflows don't change. */
export type ModelProvider = {
  call<O>(call: ModelCall<O>): Promise<{ output: O; usage: ModelUsage }>;
};

const PROVIDERS: Record<string, ModelProvider> = {
  anthropic: { call: callAnthropic },
};

export function callModel<O>(call: ModelCall<O>) {
  const name = process.env.AI_PROVIDER || "anthropic";
  const provider = PROVIDERS[name];
  if (!provider) throw new WorkflowError("The configured AI provider isn't available.", "provider");
  return provider.call(call);
}

async function callAnthropic<O>(call: ModelCall<O>): Promise<{ output: O; usage: ModelUsage }> {
  const model = call.model ?? serverEnv().aiModel;
  // Stable instructions first, so repeated requests reuse the prompt cache.
  const system: Anthropic.Beta.Messages.BetaTextBlockParam[] = [
    { type: "text", text: call.system, cache_control: { type: "ephemeral" } },
  ];
  if (call.context) {
    system.push({ type: "text", text: `The business you are working with:\n\n${call.context}`, cache_control: { type: "ephemeral" } });
  }
  const format = zodOutputFormat(call.schema as never);

  let message: Anthropic.Beta.Messages.BetaMessage;
  try {
    const stream = getClient().beta.messages.stream({
      model,
      max_tokens: call.maxTokens,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      output_config: { effort: call.effort, format: { type: "json_schema", schema: format.schema } },
      system,
      messages: [
        ...(call.history ?? []),
        {
          role: "user",
          content: call.images?.length
            ? [...call.images.map((img) => ({ type: "image" as const, source: { type: "base64" as const, media_type: img.mediaType, data: img.data } })), { type: "text" as const, text: call.prompt }]
            : call.prompt,
        },
      ],
    } as never);
    message = (await stream.finalMessage()) as Anthropic.Beta.Messages.BetaMessage;
  } catch (error) {
    throw mapProviderError(error);
  }

  if (message.stop_reason === "refusal") {
    throw new WorkflowError("The AI declined this request. Try rephrasing it. No credits were used.", "refused");
  }
  if (message.stop_reason === "max_tokens") {
    throw new WorkflowError("The response was too long and got cut off. Try narrowing the request. No credits were used.", "malformed");
  }

  const text = message.content.flatMap((block) => (block.type === "text" ? [block.text] : [])).join("");
  let output: O;
  try {
    output = call.schema.parse(JSON.parse(text));
  } catch {
    throw new WorkflowError("The AI returned an unexpected format. Please try again. No credits were used.", "malformed");
  }

  const u = message.usage;
  const price = PRICING[message.model] ?? PRICING[model] ?? PRICING["claude-opus-5-5"];
  const usage: ModelUsage = {
    model: message.model,
    inputTokens: u.input_tokens,
    outputTokens: u.output_tokens,
    cacheReadTokens: u.cache_read_input_tokens ?? 0,
    cacheWriteTokens: u.cache_creation_input_tokens ?? 0,
    costUsd:
      (u.input_tokens * price.input +
        u.output_tokens * price.output +
        (u.cache_read_input_tokens ?? 0) * price.cacheRead +
        (u.cache_creation_input_tokens ?? 0) * price.cacheWrite) /
      1_000_000,
  };
  return { output, usage };
}

function mapProviderError(error: unknown) {
  if (error instanceof Anthropic.AuthenticationError || error instanceof Anthropic.PermissionDeniedError) {
    console.error("Anthropic auth error:", error.status);
    return new WorkflowError("The AI provider rejected our credentials. Check ANTHROPIC_API_KEY.", "provider");
  }
  if (error instanceof Anthropic.RateLimitError) {
    return new WorkflowError("The AI provider is rate limiting requests right now. Try again in a minute. No credits were used.", "provider");
  }
  if (error instanceof Anthropic.BadRequestError) {
    console.error("Anthropic bad request:", error.message);
    return new WorkflowError("The AI provider couldn't process this request. No credits were used.", "provider");
  }
  if (error instanceof Anthropic.APIConnectionTimeoutError) {
    return new WorkflowError("The AI took too long to respond. Please try again. No credits were used.", "provider");
  }
  if (error instanceof Anthropic.APIError) {
    console.error("Anthropic API error:", error.status);
    return new WorkflowError("The AI provider had a problem. Please try again shortly. No credits were used.", "provider");
  }
  console.error("Model call failed:", error);
  return new WorkflowError("Something went wrong reaching the AI provider. No credits were used.", "provider");
}
