import { beforeAll, describe, expect, it } from "vitest";
import { emitEvent, tick } from "@/lib/automation/engine";
import type { RunRow } from "@/lib/automation/catalog";
import { PgliteDb, getPglite } from "@/lib/db/pglite";

/** Runs rules against real migrations: what fires, what waits for approval, and what can't fire twice. */

process.env.PGLITE_DATA_DIR = "memory://";

const admin = new PgliteDb(null);
let owner: string;
let ws: string;

const addRule = async (fields: Record<string, unknown>) => {
  const [rule] = await admin.insert<{ id: string }>("automation_rules", { workspace_id: ws, name: "Rule", enabled: true, created_by: owner, ...fields });
  return rule.id;
};
const runsFor = (ruleId: string) => admin.select<RunRow>("automation_runs", { where: { rule_id: ruleId } });

beforeAll(async () => {
  const pg = await getPglite();
  const { rows } = await pg.query<{ id: string }>("insert into auth.users (email) values ('owner@example.com') returning id");
  owner = rows[0].id;
  ws = await admin.rpc<string>("create_workspace", { p_name: "W", p_owner: owner });
  await admin.update("subscriptions", { workspace_id: ws }, { plan: "pro" });
});

describe("automation engine", () => {
  it("creates a task when its trigger fires", async () => {
    const id = await addRule({ trigger_type: "campaign_created", action_type: "create_task", action_config: { title: "Check the campaign", priority: "high" } });
    await emitEvent(ws, "campaign_created", { entityId: owner, title: "Launch" }, "campaign:1");
    const [run] = await runsFor(id);
    expect(run.status).toBe("succeeded");
    expect(await admin.select("tasks", { where: { workspace_id: ws, title: "Check the campaign" } })).toHaveLength(1);
  });

  it("never fires twice for the same event", async () => {
    const id = await addRule({ trigger_type: "metric_recorded", action_type: "notify", action_config: { message: "New data" } });
    await emitEvent(ws, "metric_recorded", { title: "x" }, "same-event");
    await emitEvent(ws, "metric_recorded", { title: "x" }, "same-event");
    expect(await runsFor(id)).toHaveLength(1);
  });

  it("holds a rule that needs approval, and doesn't act on it", async () => {
    const id = await addRule({ trigger_type: "workflow:growth_plan", action_type: "create_task", action_config: { title: "Held task" }, requires_approval: true });
    await emitEvent(ws, "workflow:growth_plan", { title: "Plan" }, "plan:1");
    const [run] = await runsFor(id);
    expect(run.status).toBe("awaiting_approval");
    expect(await admin.select("tasks", { where: { workspace_id: ws, title: "Held task" } })).toHaveLength(0);
  });

  it("applies conditions", async () => {
    const id = await addRule({ trigger_type: "workflow:website_audit", action_type: "notify", conditions: { min_issues: 3 } });
    await emitEvent(ws, "workflow:website_audit", { issues: 2 }, "audit:few");
    expect(await runsFor(id)).toHaveLength(0);
    await emitEvent(ws, "workflow:website_audit", { issues: 4 }, "audit:many");
    expect(await runsFor(id)).toHaveLength(1);
  });

  it("ignores disabled rules", async () => {
    const id = await addRule({ trigger_type: "competitor_changed", action_type: "notify", enabled: false });
    await emitEvent(ws, "competitor_changed", { title: "x" }, "c:1");
    expect(await runsFor(id)).toHaveLength(0);
  });

  it("finds overdue tasks on the scheduled check, once each", async () => {
    const id = await addRule({ trigger_type: "task_overdue", action_type: "notify", action_config: { message: "Overdue" } });
    await admin.insert("tasks", { workspace_id: ws, title: "Late", due_date: "2020-01-01" });
    await tick(ws);
    await tick(ws);
    expect(await runsFor(id)).toHaveLength(1);
  });

  it("records a failure instead of crashing, and schedules a retry", async () => {
    const id = await addRule({ trigger_type: "schedule", schedule: "daily", action_type: "campaign_assets" });
    await tick(ws);
    const [run] = await runsFor(id);
    expect(run.status).toBe("retrying");
    expect(run.error).toContain("No campaign");
    expect(run.next_attempt_at).toBeTruthy();
  });
});
