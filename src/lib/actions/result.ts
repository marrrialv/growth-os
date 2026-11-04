import "server-only";
import { ZodError } from "zod";
import { DbError } from "@/lib/db";
import { ActionError } from "@/lib/workspace";

export type ActionResult<T = undefined> = { ok: true; data: T } | { ok: false; error: string };

/** Runs a server action body and converts failures to messages that are safe to show. */
export async function safely<T>(fn: () => Promise<T>): Promise<ActionResult<T>> {
  try {
    return { ok: true, data: await fn() };
  } catch (error) {
    // Next.js uses thrown errors for redirects and not-found; let them through.
    if (error && typeof error === "object" && "digest" in error) throw error;
    if (error instanceof ActionError) return { ok: false, error: error.message };
    if (error instanceof ZodError) return { ok: false, error: error.issues[0]?.message ?? "Please check your input." };
    if (error instanceof DbError) {
      console.error("Database error:", error.message);
      return { ok: false, error: "We couldn't save that. Please try again." };
    }
    console.error("Action failed:", error);
    return { ok: false, error: "Something went wrong. Please try again." };
  }
}
