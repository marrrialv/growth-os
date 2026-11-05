import type { MetricPoint } from "@/lib/integrations/connectors";

function splitLine(line: string) {
  const cells: string[] = [];
  let current = "";
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (c === '"') {
      if (quoted && line[i + 1] === '"') {
        current += '"';
        i++;
      } else quoted = !quoted;
    } else if (c === "," && !quoted) {
      cells.push(current.trim());
      current = "";
    } else current += c;
  }
  cells.push(current.trim());
  return cells;
}

/** A metric name becomes a stable key, so imported rows land on the same metric each time. */
export const metricKey = (label: string) => `csv_${label.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "").slice(0, 50)}`;

/**
 * Parses rows of date, metric, value (and optional unit). Anything it can't read is
 * reported as an error rather than guessed at, because invented numbers would be worse
 * than missing ones.
 */
export function parseMetricCsv(text: string): { points: MetricPoint[]; errors: string[] } {
  const lines = text.split(/\r?\n/).filter((l) => l.trim());
  const errors: string[] = [];
  if (lines.length < 2) return { points: [], errors: ["The file needs a header row and at least one row of data."] };
  const header = splitLine(lines[0]).map((h) => h.toLowerCase());
  const col = (name: string) => header.indexOf(name);
  if (col("date") < 0 || col("metric") < 0 || col("value") < 0) {
    return { points: [], errors: ["The first row must name the columns: date, metric, value."] };
  }
  const points: MetricPoint[] = [];
  lines.slice(1).forEach((line, i) => {
    const row = i + 2;
    const cells = splitLine(line);
    const date = cells[col("date")] ?? "";
    const label = cells[col("metric")] ?? "";
    const rawValue = (cells[col("value")] ?? "").replace(/[$,%\s]/g, "");
    const value = Number(rawValue);
    const parsed = new Date(`${date}T00:00:00Z`);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== date) {
      errors.push(`Row ${row}: the date must look like 2026-03-31.`);
    } else if (!label) {
      errors.push(`Row ${row}: the metric name is missing.`);
    } else if (rawValue === "" || !Number.isFinite(value)) {
      errors.push(`Row ${row}: "${cells[col("value")] ?? ""}" isn't a number.`);
    } else {
      const unitCell = col("unit") >= 0 ? cells[col("unit")]?.toLowerCase() : "";
      const unit = unitCell === "currency" || (cells[col("value")] ?? "").includes("$") ? "currency" : unitCell === "percent" || (cells[col("value")] ?? "").includes("%") ? "percent" : "number";
      points.push({ key: metricKey(label), label: label.slice(0, 80), unit, higherIsBetter: true, date, value });
    }
  });
  return { points, errors };
}
