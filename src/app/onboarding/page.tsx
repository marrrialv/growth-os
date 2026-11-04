import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { OnboardingFlow } from "@/components/app/onboarding-flow";
import { loadWorkspaceContext } from "@/lib/workspace";

export const metadata: Metadata = { title: "Set up your workspace", robots: { index: false } };

export default async function OnboardingPage({ searchParams }: { searchParams: Promise<{ new?: string; path?: string }> }) {
  const ctx = await loadWorkspaceContext();
  if (ctx === "no-user") redirect("/login");
  const { new: creatingAnother, path } = await searchParams;
  if (ctx !== "no-workspace" && ctx.business && !creatingAnother) redirect("/app");
  return <OnboardingFlow initialPath={path === "beginner" ? "beginner" : undefined} />;
}
