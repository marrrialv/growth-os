/** What automation rules can react to and do. Client-safe, so the rule builder can show it. */

export const TRIGGERS = [
  { id: "workflow:website_audit", label: "A website audit finishes", hint: "Optionally only with a minimum number of issues", needs: ["min_issues"] },
  { id: "task_overdue", label: "A task becomes overdue", hint: "Checked on each automation run", needs: [] },
  { id: "kpi_threshold", label: "A KPI crosses its limit", hint: "Uses the alert limit set on a metric", needs: ["metric_id"] },
  { id: "metric_recorded", label: "New performance data arrives", hint: "From manual entry, CSV import or an integration", needs: [] },
  { id: "campaign_created", label: "A campaign is created", hint: "", needs: [] },
  { id: "workflow:growth_plan", label: "A growth plan is created", hint: "", needs: [] },
  { id: "competitor_changed", label: "A competitor's site changes", hint: "Detected when a competitor is re-read", needs: [] },
  { id: "schedule", label: "On a schedule", hint: "Daily, weekly or monthly", needs: ["schedule"] },
] as const;

export const ACTIONS = [
  { id: "notify", label: "Send me a notification", ai: false, hint: "Appears in the bell menu" },
  { id: "create_task", label: "Create a task", ai: false, hint: "Added to Projects & Tasks" },
  { id: "analytics_summary", label: "Write a performance summary", ai: true, hint: "Uses AI credits" },
  { id: "refresh_competitors", label: "Re-read competitor websites", ai: false, hint: "Reads public pages and records what changed" },
  { id: "campaign_assets", label: "Draft assets for the campaign", ai: true, hint: "Uses AI credits. Drafts only, and nothing is published." },
] as const;

export type TriggerId = (typeof TRIGGERS)[number]["id"];
export type ActionId = (typeof ACTIONS)[number]["id"];

export type RuleRow = {
  id: string;
  workspace_id: string;
  name: string;
  trigger_type: TriggerId;
  conditions: { min_issues?: number; metric_id?: string };
  action_type: ActionId;
  action_config: { title?: string; message?: string; priority?: string };
  requires_approval: boolean;
  schedule: "daily" | "weekly" | "monthly" | null;
  enabled: boolean;
  last_fired_at: string | null;
  created_by: string | null;
};

export type RunRow = {
  id: string;
  workspace_id: string;
  rule_id: string;
  status: "awaiting_approval" | "running" | "succeeded" | "failed" | "retrying" | "rejected";
  dedupe_key: string;
  summary: string;
  payload: Record<string, unknown>;
  result: string;
  error: string;
  attempts: number;
  next_attempt_at: string | null;
  created_at: string;
  finished_at: string | null;
};

/** Ready-made rules, so people don't start from a blank form. */
export const RULE_TEMPLATES = [
  { name: "Task for audit issues", trigger_type: "workflow:website_audit", conditions: { min_issues: 3 }, action_type: "create_task", action_config: { title: "Review the issues found in the latest audit", priority: "high" }, requires_approval: false },
  { name: "Tell me about overdue tasks", trigger_type: "task_overdue", conditions: {}, action_type: "notify", action_config: { message: "A task is overdue" }, requires_approval: false },
  { name: "Explain KPI drops", trigger_type: "kpi_threshold", conditions: {}, action_type: "analytics_summary", action_config: {}, requires_approval: true },
  { name: "Draft assets for new campaigns", trigger_type: "campaign_created", conditions: {}, action_type: "campaign_assets", action_config: {}, requires_approval: true },
  { name: "Weekly competitor check", trigger_type: "schedule", conditions: {}, action_type: "refresh_competitors", action_config: {}, requires_approval: false, schedule: "weekly" },
  { name: "Summarize new data", trigger_type: "metric_recorded", conditions: {}, action_type: "notify", action_config: { message: "New performance data arrived" }, requires_approval: false },
] as const;

/** Plain-English description of what a rule will do. Shown before saving. */
export function describeRule(rule: Pick<RuleRow, "trigger_type" | "action_type" | "requires_approval" | "schedule" | "conditions" | "action_config">) {
  const trigger = TRIGGERS.find((t) => t.id === rule.trigger_type)?.label ?? rule.trigger_type;
  const action = ACTIONS.find((a) => a.id === rule.action_type)?.label ?? rule.action_type;
  const when = rule.trigger_type === "schedule" ? `Every ${rule.schedule === "daily" ? "day" : rule.schedule === "monthly" ? "month" : "week"}` : `When ${trigger.charAt(0).toLowerCase()}${trigger.slice(1)}`;
  const extra = rule.conditions?.min_issues ? ` with at least ${rule.conditions.min_issues} issues` : "";
  const approval = rule.requires_approval ? ", after you approve it" : "";
  return `${when}${extra}: ${action.charAt(0).toLowerCase()}${action.slice(1)}${approval}.`;
}
