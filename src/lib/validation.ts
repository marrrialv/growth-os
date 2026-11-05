import type { z } from "zod";

/**
 * Validates a partial update, keeping only the fields that were sent. Zod applies
 * defaults inside .partial(), so without this a one-field update would reset every
 * other field that has a default.
 */
export function parsePatch<S extends z.ZodObject>(schema: S, raw: unknown) {
  const parsed = schema.partial().parse(raw) as Record<string, unknown>;
  const sent = new Set(Object.keys((raw ?? {}) as object));
  return Object.fromEntries(Object.entries(parsed).filter(([key]) => sent.has(key))) as Partial<z.output<S>>;
}
