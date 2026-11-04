import "server-only";
import { businessSummary, websiteAudit } from "./workflows/business";
import { contentPlan } from "./workflows/content";
import { launchPath } from "./workflows/launch";
import { marketingGenerate } from "./workflows/marketing";
import { conversionStudio, pricingAdvisor, retentionOptimizer } from "./workflows/optimization";
import { analyticsSummary, competitorAnalyze, competitorCompare, growthPlan, strategistChat } from "./workflows/strategy";
import type { Workflow } from "./types";

export const WORKFLOWS: Record<string, Workflow> = Object.fromEntries(
  [
    businessSummary,
    websiteAudit,
    marketingGenerate,
    contentPlan,
    launchPath,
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
