import "server-only";
import { createHash } from "node:crypto";
import { getAdminDb, type Db } from "@/lib/db";
import { recordKnowledge } from "@/lib/knowledge";
import { inspectSite, type SiteFacts } from "@/lib/web/inspect";

/** The parts of a public page we compare over time. Volatile details like word counts are left out. */
export function comparableFacts(site: SiteFacts) {
  const h = site.home;
  return {
    title: h.title,
    description: h.metaDescription,
    headline: h.h1.join(" | "),
    sections: [...h.h2].sort(),
    calls_to_action: [...h.ctas].sort(),
    navigation: [...h.nav].sort(),
    prices: [...h.pricingMentions, ...site.extraPages.flatMap((p) => p.pricingMentions)].sort(),
    trust_signals: [...h.trustSignals].sort(),
  };
}

export type ComparableFacts = ReturnType<typeof comparableFacts>;
export type FactChange = { field: keyof ComparableFacts; label: string; before: string; after: string };

const LABELS: Record<keyof ComparableFacts, string> = {
  title: "Page title",
  description: "Meta description",
  headline: "Main headline",
  sections: "Page sections",
  calls_to_action: "Calls to action",
  navigation: "Navigation",
  prices: "Prices shown",
  trust_signals: "Trust signals",
};

const asText = (value: string | string[]) => (Array.isArray(value) ? value.join(", ") : value);

export function diffFacts(before: ComparableFacts, after: ComparableFacts): FactChange[] {
  return (Object.keys(LABELS) as (keyof ComparableFacts)[]).flatMap((field) => {
    const a = asText(before[field] ?? "");
    const b = asText(after[field] ?? "");
    return a === b ? [] : [{ field, label: LABELS[field], before: a, after: b }];
  });
}

/**
 * Re-reads a competitor's public pages and records what changed since last time. Reads
 * only what any visitor can see; if a site blocks automated access, that's reported rather
 * than worked around.
 */
export async function refreshCompetitor(db: Db, workspaceId: string, competitorId: string) {
  const competitor = await db.one<{ id: string; name: string; website_url: string }>("competitor_profiles", { id: competitorId, workspace_id: workspaceId });
  if (!competitor) throw new Error("That competitor wasn't found.");
  return recordCompetitorSnapshot(db, workspaceId, competitor, await inspectSite(competitor.website_url));
}

/** Stores what the public pages said at this moment, and what changed since the last reading. */
export async function recordCompetitorSnapshot(db: Db, workspaceId: string, competitor: { id: string; name: string }, site: SiteFacts) {
  const competitorId = competitor.id;
  const facts = comparableFacts(site);
  const fingerprint = createHash("sha256").update(JSON.stringify(facts)).digest("hex");
  // History is server-owned, so people can read it but not rewrite it. Callers have already verified the competitor belongs to this workspace.
  const admin = getAdminDb();
  const [previous] = await admin.select<{ facts: ComparableFacts; fingerprint: string }>("competitor_snapshots", {
    where: { workspace_id: workspaceId, competitor_id: competitorId },
    order: [{ column: "created_at", ascending: false }],
    limit: 1,
  });
  const changes = previous && previous.fingerprint !== fingerprint ? diffFacts(previous.facts, facts) : [];
  if (!previous || changes.length) {
    await admin.insert("competitor_snapshots", {
      workspace_id: workspaceId,
      competitor_id: competitorId,
      facts,
      fingerprint,
      changes,
      source_url: site.home.url,
    });
  }
  await db.update("competitor_profiles", { id: competitorId, workspace_id: workspaceId }, { page_data: site });
  if (facts.headline) {
    await recordKnowledge(db, workspaceId, [{
      category: "competitors",
      statement: `${competitor.name} leads with: "${facts.headline}"`,
      evidence: "observed",
      confidence: "high",
      sourceType: "website",
      sourceLabel: site.home.url,
      sourceRef: site.home.url,
      dedupeKey: `competitor:${competitorId}:headline`,
    }]);
  }
  if (changes.length) {
    const { emitEvent } = await import("@/lib/automation/engine");
    await emitEvent(workspaceId, "competitor_changed", { entityId: competitorId, title: `${competitor.name}: ${changes.map((c) => c.label).join(", ")}`, href: `/app/competitors?competitor=${competitorId}` }, `competitor:${competitorId}:${fingerprint}`).catch(() => {});
  }
  return { site, changes, first: !previous };
}
