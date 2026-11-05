import { beforeAll, describe, expect, it } from "vitest";
import { PgliteDb, getPglite } from "@/lib/db/pglite";

/** Runs the real migrations in embedded Postgres and checks tenant isolation as real database roles. */

process.env.PGLITE_DATA_DIR = "memory://";

let alice: PgliteDb;
let bob: PgliteDb;
let aliceWs: string;
let bobWs: string;
let aliceId: string;
let bobId: string;

async function createUser(email: string) {
  const pg = await getPglite();
  const { rows } = await pg.query<{ id: string }>("insert into auth.users (email) values ($1) returning id", [email]);
  return rows[0].id;
}

beforeAll(async () => {
  aliceId = await createUser("alice@example.com");
  bobId = await createUser("bob@example.com");
  alice = new PgliteDb(aliceId);
  bob = new PgliteDb(bobId);
  aliceWs = await new PgliteDb(null).rpc<string>("create_workspace", { p_name: "Alice Co", p_owner: aliceId });
  bobWs = await new PgliteDb(null).rpc<string>("create_workspace", { p_name: "Bob Co", p_owner: bobId });
  await alice.insert("tasks", { workspace_id: aliceWs, title: "Alice's task" });
});

describe("workspace isolation", () => {
  it("creating a workspace makes the caller its owner, on the free plan", async () => {
    const [member] = await alice.select<{ role: string }>("workspace_members", { where: { workspace_id: aliceWs, user_id: aliceId } });
    expect(member.role).toBe("owner");
    const sub = await alice.one<{ plan: string }>("subscriptions", { workspace_id: aliceWs });
    expect(sub?.plan).toBe("free");
  });

  it("hides another workspace's rows", async () => {
    expect(await bob.select("tasks", { where: { workspace_id: aliceWs } })).toHaveLength(0);
    expect(await bob.select("workspaces", { where: { id: aliceWs } })).toHaveLength(0);
    expect(await bob.select("workspace_members", { where: { workspace_id: aliceWs } })).toHaveLength(0);
  });

  it("refuses inserting into another workspace", async () => {
    await expect(bob.insert("tasks", { workspace_id: aliceWs, title: "Injected" })).rejects.toThrow();
  });

  it("can't update or delete another workspace's rows", async () => {
    const updated = await bob.update("tasks", { workspace_id: aliceWs }, { title: "Hacked" });
    expect(updated).toHaveLength(0);
    await bob.remove("tasks", { workspace_id: aliceWs });
    const [task] = await alice.select<{ title: string }>("tasks", { where: { workspace_id: aliceWs } });
    expect(task.title).toBe("Alice's task");
  });

  it("can't move your own row into another workspace", async () => {
    const [task] = await alice.select<{ id: string }>("tasks", { where: { workspace_id: aliceWs } });
    await expect(alice.update("tasks", { id: task.id }, { workspace_id: bobWs })).rejects.toThrow();
  });
});

describe("server-owned tables", () => {
  it("users can't change their own plan", async () => {
    // With no update policy, RLS matches zero rows rather than raising an error.
    expect(await alice.update("subscriptions", { workspace_id: aliceWs }, { plan: "agency" })).toHaveLength(0);
    const sub = await alice.one<{ plan: string }>("subscriptions", { workspace_id: aliceWs });
    expect(sub?.plan).toBe("free");
  });

  it("users can't write to the usage ledger or read Stripe events", async () => {
    await expect(alice.insert("usage_ledger", { workspace_id: aliceWs, workflow: "x", credits: 0, period_month: "2026-01-01" })).rejects.toThrow();
    await expect(alice.select("stripe_events")).rejects.toThrow();
  });

  it("the admin handle can write them", async () => {
    const admin = new PgliteDb(null);
    const rows = await admin.update<{ plan: string }>("subscriptions", { workspace_id: aliceWs }, { plan: "pro" });
    expect(rows[0].plan).toBe("pro");
    await admin.update("subscriptions", { workspace_id: aliceWs }, { plan: "free" });
  });
});

describe("membership", () => {
  it("a plain member can read but can't delete the workspace, rename it, or remove the owner", async () => {
    const admin = new PgliteDb(null);
    await admin.insert("workspace_members", { workspace_id: aliceWs, user_id: bobId, role: "member" });
    expect(await bob.select("tasks", { where: { workspace_id: aliceWs } })).toHaveLength(1);

    await bob.remove("workspaces", { id: aliceWs });
    expect(await alice.select("workspaces", { where: { id: aliceWs } })).toHaveLength(1);

    expect(await bob.update("workspaces", { id: aliceWs }, { name: "Taken" })).toHaveLength(0);

    await bob.remove("workspace_members", { workspace_id: aliceWs, user_id: aliceId });
    expect(await alice.select("workspace_members", { where: { workspace_id: aliceWs, user_id: aliceId } })).toHaveLength(1);

    await admin.remove("workspace_members", { workspace_id: aliceWs, user_id: bobId });
    expect(await bob.select("tasks", { where: { workspace_id: aliceWs } })).toHaveLength(0);
  });
});

describe("data shapes match the Supabase adapter", () => {
  it("returns dates as strings, json as objects, and arrays as arrays", async () => {
    const [task] = await alice.insert<{ due_date: string; created_at: string }>("tasks", { workspace_id: aliceWs, title: "Dated", due_date: "2026-03-05" });
    expect(task.due_date).toBe("2026-03-05");
    expect(typeof task.created_at).toBe("string");
    const [profile] = await alice.insert<{ model_answers: { a: string }; challenges: string[] }>("business_profiles", {
      workspace_id: aliceWs,
      name: "Alice Co",
      business_model: "saas",
      model_answers: { a: "b" },
      challenges: ["x", "y"],
    });
    expect(profile.model_answers.a).toBe("b");
    expect(profile.challenges).toEqual(["x", "y"]);
  });

  it("supports upsert, in, and range conditions", async () => {
    const [metric] = await alice.upsert<{ id: string }>("metrics", { workspace_id: aliceWs, key: "mrr", label: "MRR" }, "workspace_id,key");
    await alice.upsert("metric_snapshots", { workspace_id: aliceWs, metric_id: metric.id, period_date: "2026-01-01", value: 10 }, "metric_id,period_date");
    await alice.upsert("metric_snapshots", { workspace_id: aliceWs, metric_id: metric.id, period_date: "2026-01-01", value: 20 }, "metric_id,period_date");
    const rows = await alice.select<{ value: number }>("metric_snapshots", { where: { metric_id: [metric.id], period_date: { gte: "2025-12-01", lte: "2026-02-01" } } });
    expect(rows).toHaveLength(1);
    expect(rows[0].value).toBe(20);
  });

  it("rejects unsafe identifiers", async () => {
    await expect(alice.select("tasks; drop table tasks")).rejects.toThrow(/Invalid identifier/);
  });
});
