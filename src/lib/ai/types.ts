import type { z } from "zod";
import type { Feature, PlanId } from "@/lib/billing/plans";
import type { ContextScope, ContextSource } from "@/lib/context/engine";
import type { Db } from "@/lib/db";
import type { BusinessProfile, ModuleId } from "@/lib/domain";

export type Effort = "low" | "medium" | "high" | "xhigh" | "max";

export type RunEnv = {
  db: Db;
  workspaceId: string;
  userId: string;
  business: BusinessProfile;
  plan: PlanId;
};

export type PersistEnv = RunEnv & { generationId: string; isFallback: boolean };
export type Persisted = { id?: string; href?: string; output?: unknown; notify?: { title: string; body?: string } };

/* eslint-disable @typescript-eslint/no-explicit-any -- the registry holds workflows of many input and output types */
export type Workflow<I = any, O = any, E = any> = {
  id: string;
  label: string;
  module: ModuleId;
  /** Credits charged on success. Preview runs without an AI provider cost nothing. */
  credits: number;
  feature: Feature | null;
  effort: Effort;
  maxTokens: number;
  scopes: ContextScope[];
  stages: string[];
  input: z.ZodType<I>;
  output: z.ZodType<O>;
  system: string;
  /** Extra plan checks and data gathering, e.g. fetching a website. May throw user-safe errors. */
  prepare?: (input: I, env: RunEnv) => Promise<E>;
  prompt: (input: I, extra: E) => string;
  /** Images to send with the prompt, for workflows that look at pictures. */
  images?: (input: I, extra: E) => { mediaType: "image/png" | "image/jpeg" | "image/gif" | "image/webp"; data: string }[];
  /** Used when no API key is configured. Must be honest: real facts or clearly generic templates only. */
  fallback: (input: I, extra: E, env: RunEnv) => O;
  persist: (output: O, input: I, extra: E, env: PersistEnv) => Promise<Persisted>;
  /** Facts about the result that automation rules can match on. */
  eventPayload?: (output: O) => Record<string, unknown>;
};

export function defineWorkflow<I, O, E = undefined>(workflow: Workflow<I, O, E>): Workflow<I, O, E> {
  return workflow;
}

export type RunResult = {
  generationId: string;
  isFallback: boolean;
  output: unknown;
  sources: ContextSource[];
  id?: string;
  href?: string;
};

export type RunEvent =
  | { type: "stage"; index: number; label: string }
  | { type: "done"; result: RunResult }
  | { type: "error"; message: string; code: string };

export class WorkflowError extends Error {
  constructor(
    message: string,
    public code: "invalid_input" | "plan_required" | "credit_limit" | "rate_limited" | "provider" | "malformed" | "refused" | "fetch" | "unknown",
  ) {
    super(message);
  }
}
