import type { Metadata } from "next";
import { ContentPlanner } from "@/components/app/content-planner";
import { GalleryHorizontalEnd } from "lucide-react";
import Link from "next/link";
import { PageHeader } from "@/components/app/primitives";
import { buttonVariants } from "@/components/ui/button";
import type { GeneratedAsset } from "@/lib/domain";
import { requireWorkspace } from "@/lib/workspace";

export const metadata: Metadata = { title: "Content Planner" };

export default async function ContentPage({ searchParams }: { searchParams: Promise<{ asset?: string }> }) {
  const { db, workspace, business } = await requireWorkspace();
  const { asset } = await searchParams;
  const plans = await db.select<GeneratedAsset>("generated_assets", {
    where: { workspace_id: workspace.id, module: "content" },
    order: [{ column: "created_at", ascending: false }],
    limit: 30,
  });
  const selected = plans.find((p) => p.id === asset) ?? (asset ? null : plans[0] ?? null);
  return (
    <>
      <PageHeader title="Content Planner" description="Know exactly what to post this week, and how to make it: the idea, the point of view, what to film or design, and the exact words." actions={<Link href="/app/creative/new" className={buttonVariants({ variant: "outline", size: "sm" })}><GalleryHorizontalEnd /> Design a carousel</Link>} />
      <ContentPlanner key={selected?.id ?? "new"} plans={plans} selected={selected} beginner={business!.marketing_experience === "beginner"} />
    </>
  );
}
