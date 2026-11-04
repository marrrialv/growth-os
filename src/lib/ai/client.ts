"use client";

import { useCallback, useRef, useState } from "react";
import type { RunEvent, RunResult } from "./types";

export type WorkflowStatus = "idle" | "running" | "done" | "error";

export type WorkflowState = {
  status: WorkflowStatus;
  stageIndex: number;
  stageLabel: string;
  stagesSeen: string[];
  result: RunResult | null;
  error: string | null;
  errorCode: string | null;
};

const initial: WorkflowState = { status: "idle", stageIndex: 0, stageLabel: "", stagesSeen: [], result: null, error: null, errorCode: null };

/** Runs a workflow through the streaming API route and tracks its real stages. */
export function useWorkflow(workflow: string) {
  const [state, setState] = useState<WorkflowState>(initial);
  const abort = useRef<AbortController | null>(null);

  const run = useCallback(
    async (input: unknown = {}): Promise<RunResult | null> => {
      abort.current?.abort();
      const controller = new AbortController();
      abort.current = controller;
      setState({ ...initial, status: "running" });
      try {
        const response = await fetch("/api/ai/run", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ workflow, input }),
          signal: controller.signal,
        });
        if (!response.ok || !response.body) {
          const body = await response.json().catch(() => null);
          throw new Error(body?.error ?? "The request failed. Please try again.");
        }
        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";
        let final: RunResult | null = null;
        for (;;) {
          const { value, done } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split("\n");
          buffer = lines.pop() ?? "";
          for (const line of lines) {
            if (!line.trim()) continue;
            const event = JSON.parse(line) as RunEvent;
            if (event.type === "stage") {
              setState((s) => ({
                ...s,
                stageIndex: event.index,
                stageLabel: event.label,
                stagesSeen: s.stagesSeen.includes(event.label) ? s.stagesSeen : [...s.stagesSeen, event.label],
              }));
            } else if (event.type === "done") {
              final = event.result;
              setState((s) => ({ ...s, status: "done", result: event.result }));
            } else {
              setState((s) => ({ ...s, status: "error", error: event.message, errorCode: event.code }));
            }
          }
        }
        return final;
      } catch (error) {
        if ((error as Error).name === "AbortError") return null;
        setState((s) => ({ ...s, status: "error", error: (error as Error).message || "Connection lost. Please try again.", errorCode: "unknown" }));
        return null;
      }
    },
    [workflow],
  );

  const reset = useCallback(() => {
    abort.current?.abort();
    setState(initial);
  }, []);

  return { ...state, run, reset };
}
