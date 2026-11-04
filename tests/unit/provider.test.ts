import http from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { z } from "zod";
import { callModel } from "@/lib/ai/provider";
import { WorkflowError } from "@/lib/ai/types";

/** Exercises the real SDK against a local fake of the Messages API: request shape, streaming, and failure handling. */

let server: http.Server;
let lastBody: Record<string, unknown>;
let lastHeaders: http.IncomingHttpHeaders;
let reply: { status?: number; text?: string; stopReason?: string };

function sse(text: string, stopReason: string) {
  const events = [
    ["message_start", { type: "message_start", message: { id: "msg_1", type: "message", role: "assistant", model: "claude-opus-5-5", content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 1000, output_tokens: 1, cache_read_input_tokens: 500, cache_creation_input_tokens: 100 } } }],
    ["content_block_start", { type: "content_block_start", index: 0, content_block: { type: "text", text: "" } }],
    ["content_block_delta", { type: "content_block_delta", index: 0, delta: { type: "text_delta", text } }],
    ["content_block_stop", { type: "content_block_stop", index: 0 }],
    ["message_delta", { type: "message_delta", delta: { stop_reason: stopReason, stop_sequence: null }, usage: { output_tokens: 200 } }],
    ["message_stop", { type: "message_stop" }],
  ] as const;
  return events.map(([name, data]) => `event: ${name}\ndata: ${JSON.stringify(data)}\n\n`).join("");
}

beforeAll(async () => {
  server = http.createServer((req, res) => {
    let raw = "";
    req.on("data", (chunk) => (raw += chunk));
    req.on("end", () => {
      lastBody = JSON.parse(raw);
      lastHeaders = req.headers;
      if (reply.status) {
        res.writeHead(reply.status, { "content-type": "application/json" });
        return res.end(JSON.stringify({ type: "error", error: { type: "api_error", message: "secret upstream detail" } }));
      }
      res.writeHead(200, { "content-type": "text/event-stream" });
      res.end(sse(reply.text ?? "{}", reply.stopReason ?? "end_turn"));
    });
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  process.env.ANTHROPIC_BASE_URL = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  process.env.ANTHROPIC_API_KEY = "test-key";
});
afterAll(() => void server.close());
beforeEach(() => {
  reply = {};
});

const schema = z.object({ title: z.string(), count: z.number(), tags: z.array(z.string()) });
const call = () => callModel({ system: "SYSTEM", context: "CONTEXT", prompt: "PROMPT", effort: "high", maxTokens: 1000, schema });

describe("callModel", () => {
  it("sends the expected request and returns validated output with usage", async () => {
    reply = { text: JSON.stringify({ title: "A", count: 2, tags: ["x"] }) };
    const { output, usage } = await call();
    expect(output).toEqual({ title: "A", count: 2, tags: ["x"] });

    expect(lastBody.model).toBe("claude-opus-5-5");
    expect(lastBody.stream).toBe(true);
    expect(lastBody.fallbacks).toBe("default");
    expect(String(lastHeaders["anthropic-beta"])).toContain("server-side-fallback-2026-07-01");
    expect(lastBody).not.toHaveProperty("thinking");
    expect(lastBody).not.toHaveProperty("temperature");
    const config = lastBody.output_config as { effort: string; format: { type: string; schema: { additionalProperties: boolean } } };
    expect(config.effort).toBe("high");
    expect(config.format.type).toBe("json_schema");
    expect(config.format.schema.additionalProperties).toBe(false);

    const system = lastBody.system as { text: string; cache_control: unknown }[];
    expect(system[0]).toMatchObject({ text: "SYSTEM", cache_control: { type: "ephemeral" } });
    expect(system[1].text).toContain("CONTEXT");
    expect(lastBody.messages).toEqual([{ role: "user", content: "PROMPT" }]);

    expect(usage.inputTokens).toBe(1000);
    expect(usage.outputTokens).toBe(200);
    expect(usage.cacheReadTokens).toBe(500);
    expect(usage.costUsd).toBeCloseTo((1000 * 4 + 200 * 20 + 500 * 0.2 + 100 * 5) / 1e6);
  });

  it("reports refusals", async () => {
    reply = { text: "", stopReason: "refusal" };
    await expect(call()).rejects.toMatchObject({ code: "refused" });
  });

  it("reports truncated output", async () => {
    reply = { text: '{"title":"A"', stopReason: "max_tokens" };
    await expect(call()).rejects.toMatchObject({ code: "malformed" });
  });

  it("reports malformed JSON and schema mismatches", async () => {
    reply = { text: "not json" };
    await expect(call()).rejects.toMatchObject({ code: "malformed" });
    reply = { text: JSON.stringify({ title: "A" }) };
    await expect(call()).rejects.toMatchObject({ code: "malformed" });
  });

  it("maps provider errors to safe messages", async () => {
    reply = { status: 400 };
    const error = await call().catch((e) => e);
    expect(error).toBeInstanceOf(WorkflowError);
    expect(error.code).toBe("provider");
    expect(error.message).not.toContain("secret upstream detail");
  });
});
