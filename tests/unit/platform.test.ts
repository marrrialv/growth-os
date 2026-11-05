import { randomUUID } from "node:crypto";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { z } from "zod";

process.env.PGLITE_DATA_DIR = "memory://";

import { describeRule } from "@/lib/automation/catalog";
import { comparableFacts, diffFacts } from "@/lib/competitors";
import { metricKey, parseMetricCsv } from "@/lib/csv";
import { PgliteDb, getPglite } from "@/lib/db/pglite";
import { decryptCredentials, encryptCredentials, signState, verifyState } from "@/lib/integrations/crypto";
import { ConnectorError, fetchStripe, normalizeShop } from "@/lib/integrations/connectors";
import { parsePatch } from "@/lib/validation";
import type { SiteFacts } from "@/lib/web/inspect";

describe("partial updates", () => {
  const schema = z.object({ title: z.string(), description: z.string().default(""), status: z.string().default("todo") });
  it("never resets fields that weren't sent", () => {
    expect(parsePatch(schema, { status: "done" })).toEqual({ status: "done" });
  });
  it("still validates what was sent", () => {
    expect(() => parsePatch(schema, { title: 5 })).toThrow();
  });
});

describe("metric CSV import", () => {
  it("reads rows and turns names into stable keys", () => {
    const { points, errors } = parseMetricCsv("date,metric,value\n2026-01-31,Monthly revenue,\"$1,200\"\n2026-02-28,Monthly revenue,1500");
    expect(errors).toEqual([]);
    expect(points).toHaveLength(2);
    expect(points[0]).toMatchObject({ key: metricKey("Monthly revenue"), value: 1200, unit: "currency", date: "2026-01-31" });
  });
  it("reports bad rows instead of guessing", () => {
    const { points, errors } = parseMetricCsv("date,metric,value\n01/31/2026,Revenue,10\n2026-02-30,Revenue,10\n2026-03-01,,10\n2026-03-02,Revenue,lots\n2026-03-03,Revenue,7");
    expect(points).toHaveLength(1);
    expect(errors).toHaveLength(4);
  });
  it("rejects files without the expected columns", () => {
    expect(parseMetricCsv("a,b\n1,2").points).toEqual([]);
    expect(parseMetricCsv("a,b\n1,2").errors[0]).toContain("date, metric, value");
  });
});

describe("integration credentials", () => {
  it("round-trips through encryption and detects tampering", () => {
    const secret = encryptCredentials({ api_key: "rk_test_123" });
    expect(secret).not.toContain("rk_test_123");
    expect(decryptCredentials(secret).api_key).toBe("rk_test_123");
    const flipped = secret.slice(0, -2) + (secret.endsWith("AA") ? "BB" : "AA");
    expect(() => decryptCredentials(flipped)).toThrow();
  });
  it("rejects a forged OAuth state", () => {
    const state = signState({ provider: "shopify", workspace: "w1", user: "u1" });
    expect(verifyState(state)?.workspace).toBe("w1");
    expect(verifyState(`${state.slice(0, -2)}xx`)).toBeNull();
    expect(verifyState("nonsense")).toBeNull();
  });
  it("only accepts real Shopify store addresses, so tokens can't be sent elsewhere", () => {
    expect(normalizeShop("https://My-Store.myshopify.com/")).toBe("my-store.myshopify.com");
    expect(() => normalizeShop("evil.com")).toThrow(ConnectorError);
    expect(() => normalizeShop("myshopify.com.evil.com")).toThrow(ConnectorError);
  });
});

describe("Stripe connector", () => {
  it("asks for reconnection when the key is rejected", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("{}", { status: 401 })));
    await expect(fetchStripe({ api_key: "rk_test" })).rejects.toMatchObject({ needsReconnect: true });
    vi.unstubAllGlobals();
  });
});

describe("competitor change detection", () => {
  const site = (headline: string, price: string) =>
    ({ home: { title: "T", metaDescription: "D", h1: [headline], h2: ["b", "a"], ctas: [], nav: [], pricingMentions: [price], trustSignals: [], url: "https://x.test" }, extraPages: [] }) as unknown as SiteFacts;
  it("reports only what changed", () => {
    const changes = diffFacts(comparableFacts(site("Old", "$10")), comparableFacts(site("New", "$10")));
    expect(changes.map((c) => c.field)).toEqual(["headline"]);
    expect(changes[0]).toMatchObject({ before: "Old", after: "New" });
  });
  it("finds no changes when pages match, regardless of order", () => {
    expect(diffFacts(comparableFacts(site("A", "$10")), comparableFacts(site("A", "$10")))).toEqual([]);
  });
});

describe("automation rule descriptions", () => {
  it("says plainly what a rule does and whether it waits for approval", () => {
    const text = describeRule({ trigger_type: "workflow:website_audit", action_type: "create_task", requires_approval: true, schedule: null, conditions: { min_issues: 3 }, action_config: {} });
    expect(text).toContain("at least 3 issues");
    expect(text).toContain("after you approve");
  });
});

describe("platform database rules", () => {
  const admin = new PgliteDb(null);
  let owner: string;
  let viewer: string;
  let outsider: string;
  let wsA: string;
  let wsB: string;

  const user = async () => {
    const pg = await getPglite();
    const { rows } = await pg.query<{ id: string }>("insert into auth.users (email) values ($1) returning id", [`${randomUUID()}@example.com`]);
    return rows[0].id;
  };

  beforeAll(async () => {
    [owner, viewer, outsider] = [await user(), await user(), await user()];
    wsA = await admin.rpc<string>("create_workspace", { p_name: "A", p_owner: owner });
    wsB = await admin.rpc<string>("create_workspace", { p_name: "B", p_owner: outsider });
    await admin.insert("workspace_members", { workspace_id: wsA, user_id: viewer, role: "viewer" });
  });

  it("lets viewers read but not write", async () => {
    await new PgliteDb(owner).insert("tasks", { workspace_id: wsA, title: "Owner task" });
    const asViewer = new PgliteDb(viewer);
    expect((await asViewer.select("tasks", { where: { workspace_id: wsA } })).length).toBe(1);
    await expect(asViewer.insert("tasks", { workspace_id: wsA, title: "Nope" })).rejects.toThrow();
  });

  it("refuses rows that point at another workspace", async () => {
    const asOutsider = new PgliteDb(outsider);
    const [foreign] = await asOutsider.insert<{ id: string }>("projects", { workspace_id: wsB, name: "Theirs" });
    await expect(new PgliteDb(owner).insert("tasks", { workspace_id: wsA, title: "Sneaky", project_id: foreign.id })).rejects.toThrow();
  });

  it("keeps new tables private to their workspace", async () => {
    await new PgliteDb(owner).insert("knowledge_items", { workspace_id: wsA, category: "other", statement: "Secret", evidence: "reported", source_type: "manual", dedupe_key: "k1" });
    expect(await new PgliteDb(outsider).select("knowledge_items", { where: { workspace_id: wsA } })).toEqual([]);
  });

  it("hides integration credentials from every signed-in user", async () => {
    const [integration] = await admin.insert<{ id: string }>("integrations", { workspace_id: wsA, provider: "stripe", status: "connected" });
    await admin.insert("integration_secrets", { integration_id: integration.id, ciphertext: "x" });
    await expect(new PgliteDb(owner).select("integration_secrets", {})).rejects.toThrow();
  });

  it("won't let a member write automation run history directly", async () => {
    const [rule] = await new PgliteDb(owner).insert<{ id: string }>("automation_rules", { workspace_id: wsA, name: "R", trigger_type: "task_overdue", action_type: "notify" });
    await expect(new PgliteDb(owner).insert("automation_runs", { workspace_id: wsA, rule_id: rule.id, dedupe_key: "x", status: "succeeded" })).rejects.toThrow();
  });

  it("gives the logged-out role no access to any table or function", async () => {
    const pg = await getPglite();
    const { rows: tables } = await pg.query<{ tablename: string }>("with t as materialized (select tablename from pg_tables where schemaname = 'public') select tablename from t where has_table_privilege('anon', format('public.%I', tablename), 'select,insert,update,delete')");
    expect(tables).toEqual([]);
    const { rows: functions } = await pg.query<{ proname: string }>("select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and has_function_privilege('anon', p.oid, 'execute')");
    expect(functions).toEqual([]);
  });

  it("refuses a logged-out call to a privileged function", async () => {
    const pg = await getPglite();
    await expect(pg.transaction(async (tx) => {
      await tx.query("set local role anon");
      await tx.query("select public.create_workspace('Hijacked', $1)", [owner]);
    })).rejects.toThrow(/permission denied/);
  });

  it("limits privileged functions to the server", async () => {
    const pg = await getPglite();
    for (const fn of ["public.create_workspace(text,uuid)", "public.reserve_credits(uuid,uuid,text,integer,integer,date)", "public.hit_rate_limit(text,integer,integer)"]) {
      const { rows } = await pg.query<{ user: boolean; server: boolean }>(`select has_function_privilege('authenticated', '${fn}', 'execute') as "user", has_function_privilege('service_role', '${fn}', 'execute') as server`);
      expect(rows[0]).toEqual({ user: false, server: true });
    }
  });

  it("only leaves server-owned tables without a read rule", async () => {
    const pg = await getPglite();
    const { rows } = await pg.query<{ tablename: string }>("select t.tablename from pg_tables t where t.schemaname = 'public' and t.tablename <> '_migrations' and not exists (select 1 from pg_policies p where p.schemaname = 'public' and p.tablename = t.tablename)");
    expect(rows.map((r) => r.tablename).sort()).toEqual(["integration_secrets", "rate_limits", "stripe_events"]);
  });

  it("lets members read competitor history, but not rewrite it", async () => {
    const [competitor] = await new PgliteDb(owner).insert<{ id: string }>("competitor_profiles", { workspace_id: wsA, name: "Rival", website_url: "https://example.org" });
    await admin.insert("competitor_snapshots", { workspace_id: wsA, competitor_id: competitor.id, facts: {}, fingerprint: "a", changes: [], source_url: "https://example.org" });
    expect(await new PgliteDb(viewer).select("competitor_snapshots", { where: { competitor_id: competitor.id } })).toHaveLength(1);
    expect(await new PgliteDb(outsider).select("competitor_snapshots", { where: { competitor_id: competitor.id } })).toEqual([]);
    await expect(new PgliteDb(owner).insert("competitor_snapshots", { workspace_id: wsA, competitor_id: competitor.id, facts: {}, fingerprint: "b", changes: [] })).rejects.toThrow();
  });

  it("reserves credits atomically and never past the allowance", async () => {
    const reserve = () => admin.rpc<string | null>("reserve_credits", { p_workspace: wsA, p_user: owner, p_workflow: "t", p_credits: 2, p_allowance: 5, p_period: "2026-01-01" });
    const results = await Promise.all([reserve(), reserve(), reserve(), reserve()]);
    expect(results.filter(Boolean)).toHaveLength(2);
  });

  it("counts rate limits per key and window", async () => {
    const key = `test:${randomUUID()}`;
    const hit = () => admin.rpc<boolean>("hit_rate_limit", { p_key: key, p_limit: 2, p_window_seconds: 60 });
    expect(await hit()).toBe(true);
    expect(await hit()).toBe(true);
    expect(await hit()).toBe(false);
  });
});
