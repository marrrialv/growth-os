import type { Goal, Metric, MetricSnapshot } from "@/lib/domain";

export type MetricSeries = {
  metric: Metric;
  points: { date: string; value: number; id: string; note: string; isDemo: boolean }[];
  latest: number | null;
  latestDate: string | null;
  previous: number | null;
  /** Percent change against the previous snapshot. Null when it can't be calculated. */
  change: number | null;
  /** Whether the change is in the direction this metric wants. Null when flat or unknown. */
  improving: boolean | null;
};

export function buildSeries(metrics: Metric[], snapshots: MetricSnapshot[]): MetricSeries[] {
  return metrics.map((metric) => {
    const points = snapshots
      .filter((s) => s.metric_id === metric.id)
      .sort((a, b) => a.period_date.localeCompare(b.period_date))
      .map((s) => ({ date: s.period_date, value: s.value, id: s.id, note: s.note, isDemo: s.is_demo }));
    const last = points[points.length - 1];
    const prev = points[points.length - 2];
    const change = last && prev && prev.value !== 0 ? ((last.value - prev.value) / Math.abs(prev.value)) * 100 : null;
    return {
      metric,
      points,
      latest: last?.value ?? null,
      latestDate: last?.date ?? null,
      previous: prev?.value ?? null,
      change,
      improving: change === null || Math.abs(change) < 0.05 ? null : change > 0 === metric.higher_is_better,
    };
  });
}

export type GoalProgress = { goal: Goal; series: MetricSeries | null; current: number | null; percent: number | null };

export function goalProgress(goals: Goal[], series: MetricSeries[]): GoalProgress[] {
  return goals.map((goal) => {
    const s = series.find((x) => x.metric.id === goal.metric_id) ?? null;
    const current = s?.latest ?? null;
    let percent: number | null = null;
    if (current != null && goal.target_value != null && s && s.points.length) {
      const start = s.points[0].value;
      if (s.metric.higher_is_better) {
        percent = goal.target_value === start ? 100 : ((current - start) / (goal.target_value - start)) * 100;
      } else {
        percent = start === goal.target_value ? 100 : ((start - current) / (start - goal.target_value)) * 100;
      }
      percent = Math.max(0, Math.min(100, percent));
    }
    return { goal, series: s, current, percent };
  });
}
