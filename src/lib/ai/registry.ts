import "server-only";
import { businessSummary, websiteAudit } from "./workflows/business";
import { marketingGenerate } from "./workflows/marketing";
import { conversionStudio, pricingAdvisor, retentionOptimizer } from "./workflows/optimization";
import { analyticsSummary, competitorAnalyze, competitorCompare, growthPlan, strategistChat } from "./workflows/strategy";
import type { Workflow } from "./types";

export const WORKFLOWS: Record<string, Workflow> = Object.fromEntries(
  [
    businessSummary,
    websiteAudit,
    marketingGenerate,
    strategistChat,
    pricingAdvisor,
    retentionOptimizer,
    conversionStudio,
    competitorAnalyze,
    competitorCompare,
    growthPlan,
    analyticsSummary,
  ].map((workflow) => [workflow.id, workflow as Workflow]),
);
