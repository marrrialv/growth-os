/**
 * Declarative layouts for structured AI output. One renderer and Markdown exporter
 * serve every module, which keeps outputs consistent across the product.
 */

export type ViewBlock =
  | { key: string; kind: "prose"; title?: string }
  | { key: string; kind: "findings"; title: string }
  | { key: string; kind: "recommendations"; title: string }
  | { key: string; kind: "list"; title: string; copy?: boolean }
  | { key: string; kind: "fields"; title: string; fields: [string, string][] }
  | { key: string; kind: "cards"; title: string; heading: string; meta?: string; fields: [string, string][]; copyField?: string; trackAsExperiment?: boolean }
  | { key: string; kind: "checks"; title: string }
  | { key: string; kind: "kv"; title: string; labelKey: string; valueKey: string; copy?: boolean; sourceKey?: string };

export const VIEWS: Record<string, ViewBlock[]> = {
  website_audit: [
    { key: "executive_summary", kind: "prose", title: "Executive summary" },
    {
      key: "business_understanding",
      kind: "fields",
      title: "Business understanding",
      fields: [["Positioning", "positioning"], ["Value proposition", "value_proposition"], ["Products and services", "products_services"], ["Audience signals", "target_audience_signals"]],
    },
    { key: "verified_observations", kind: "kv", title: "Verified on your site", labelKey: "area", valueKey: "observation", sourceKey: "source" },
    { key: "strengths", kind: "findings", title: "Strengths" },
    { key: "weaknesses", kind: "findings", title: "Weaknesses" },
    { key: "opportunities", kind: "findings", title: "Opportunities" },
    { key: "improvement_areas", kind: "findings", title: "Areas requiring improvement" },
    { key: "messaging_inconsistencies", kind: "findings", title: "Messaging inconsistencies" },
    { key: "seo_basics", kind: "checks", title: "SEO basics" },
    { key: "assumptions", kind: "findings", title: "Assumptions and hypotheses" },
    { key: "recommendations", kind: "recommendations", title: "Recommended next steps" },
  ],
  pricing_advisor: [
    { key: "assessment", kind: "prose", title: "Assessment" },
    { key: "data_backed", kind: "findings", title: "Supported by your data" },
    { key: "general_guidance", kind: "list", title: "General guidance, not based on your data" },
    { key: "weaknesses", kind: "findings", title: "Possible weaknesses" },
    { key: "tiers", kind: "cards", title: "Suggested tiers", heading: "name", meta: "price_guidance", fields: [["Best for", "best_for"], ["Includes", "includes"], ["Why", "rationale"]] },
    { key: "packaging_options", kind: "cards", title: "Packaging options", heading: "name", fields: [["How it works", "description"], ["Trade-off", "tradeoff"]] },
    { key: "upsells", kind: "cards", title: "Upsells and cross-sells", heading: "offer", fields: [["When", "trigger"], ["Why", "rationale"]] },
    { key: "page_messaging", kind: "kv", title: "Pricing-page messaging", labelKey: "element", valueKey: "copy", copy: true },
    { key: "recommendations", kind: "recommendations", title: "Recommendations" },
  ],
  retention_optimizer: [
    { key: "summary", kind: "prose", title: "Summary" },
    { key: "friction_points", kind: "findings", title: "Friction points" },
    { key: "emails", kind: "cards", title: "Emails", heading: "subject", meta: "timing", fields: [["Preview", "preview"], ["Goal", "goal"], ["Body", "body"]], copyField: "body" },
    { key: "campaigns", kind: "cards", title: "Retention campaigns", heading: "name", fields: [["Audience", "audience"], ["Trigger", "trigger"], ["Message", "message"], ["Measure", "metric"]] },
    { key: "churn_risks", kind: "cards", title: "Churn risks", heading: "risk", meta: "evidence", fields: [["Signal", "signal"], ["Response", "response"]] },
    { key: "recommendations", kind: "recommendations", title: "Recommendations" },
  ],
  conversion_studio: [
    { key: "summary", kind: "prose", title: "Summary" },
    { key: "friction", kind: "findings", title: "Conversion friction" },
    { key: "headlines", kind: "list", title: "Headlines", copy: true },
    { key: "ctas", kind: "list", title: "Calls to action", copy: true },
    { key: "value_propositions", kind: "list", title: "Value propositions", copy: true },
    { key: "alternative_messaging", kind: "cards", title: "Alternative messaging", heading: "angle", fields: [["Headline", "headline"], ["Subhead", "subhead"]] },
    { key: "page_structure", kind: "cards", title: "Page structure", heading: "section", meta: "purpose", fields: [["Headline", "headline"], ["Body", "body"], ["CTA", "cta"]], copyField: "body" },
    { key: "ab_tests", kind: "cards", title: "A/B tests", heading: "hypothesis", fields: [["Control", "control"], ["Variant", "variant"], ["Primary metric", "metric"]], trackAsExperiment: true },
    { key: "trust_signals", kind: "cards", title: "Trust signals", heading: "signal", fields: [["Where", "placement"], ["Why", "why"]] },
    { key: "recommendations", kind: "recommendations", title: "Recommendations" },
  ],
  analytics_summary: [
    { key: "summary", kind: "prose" },
    { key: "wins", kind: "list", title: "What's working" },
    { key: "attention", kind: "cards", title: "Needs attention", heading: "metric", fields: [["What the numbers show", "observation"], ["Suggested next step", "suggested_next"]] },
    { key: "caveats", kind: "list", title: "Caveats" },
    { key: "recommendations", kind: "recommendations", title: "Recommendations" },
  ],
  competitor_compare: [
    { key: "summary", kind: "prose", title: "Summary" },
    { key: "threats", kind: "findings", title: "Things to watch" },
    { key: "unknowns", kind: "list", title: "What we don't know" },
    { key: "recommendations", kind: "recommendations", title: "Possible ways to differentiate" },
  ],
};

type Dict = Record<string, unknown>;

const asText = (value: unknown) => (Array.isArray(value) ? value.join(", ") : String(value ?? ""));

/** Converts a structured output to Markdown for copying and exporting. */
export function toMarkdown(title: string, blocks: ViewBlock[], output: Dict) {
  const out: string[] = [`# ${title}`];
  for (const block of blocks) {
    const value = output[block.key];
    if (value == null || (Array.isArray(value) && !value.length) || value === "") continue;
    if ("title" in block && block.title) out.push(`\n## ${block.title}`);
    const rows = value as Dict[];
    switch (block.kind) {
      case "prose":
        out.push(String(value));
        break;
      case "findings":
        out.push(...rows.map((f) => `- **${f.evidence}**: ${f.statement}${f.source ? ` (${f.source})` : ""}`));
        break;
      case "list":
        out.push(...(value as string[]).map((s) => `- ${s}`));
        break;
      case "fields":
        out.push(...block.fields.map(([label, key]) => `**${label}:** ${asText((value as Dict)[key])}`));
        break;
      case "cards":
        for (const row of rows) {
          out.push(`\n### ${row[block.heading]}${block.meta ? ` (${row[block.meta]})` : ""}`);
          out.push(...block.fields.filter(([, k]) => row[k]).map(([label, key]) => `**${label}:** ${asText(row[key])}`));
        }
        break;
      case "checks":
        out.push(...rows.map((c) => `- ${c.status}: ${c.check}. ${c.detail}`));
        break;
      case "kv":
        out.push(...rows.map((r) => `- **${r[block.labelKey]}:** ${r[block.valueKey]}`));
        break;
      case "recommendations":
        for (const r of rows) {
          out.push(`\n### ${r.title} (${r.priority})`, String(r.what), `**Why:** ${r.why}`, `**Expected benefit:** ${r.expected_benefit}`);
          const steps = r.steps as string[];
          if (steps?.length) out.push("**Steps:**", ...steps.map((s, i) => `${i + 1}. ${s}`));
          const assumptions = r.assumptions as string[];
          if (assumptions?.length) out.push(`**Assumes:** ${assumptions.join("; ")}`);
          out.push(`**Measure:** ${r.success_measure}`);
        }
        break;
    }
  }
  return out.join("\n");
}

export function downloadText(filename: string, text: string, type = "text/markdown") {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
