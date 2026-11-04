"use client";

import { AnimatePresence, motion } from "motion/react";
import { ArrowRight, Globe, LayoutDashboard, Rocket } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";
import { Logo } from "@/components/logo";
import { Sprout } from "@/components/sprout";
import { Button } from "@/components/ui/button";
import { useWorkflow } from "@/lib/ai/client";
import { ErrorNote, PreviewBanner, WorkflowProgress } from "./primitives";

type Summary = { summary: string; positioning_read: string; known_gaps: string[]; next_action: { title: string; why: string; module: string } };

/** The moment after onboarding: writes the first business summary, then points to the most useful next step. */
export function OnboardingWelcome({ name, websiteUrl, beginner, existing }: { name: string; websiteUrl: string | null; beginner: boolean; existing: { summary: Summary; isFallback: boolean } | null }) {
  const router = useRouter();
  const workflow = useWorkflow("business_summary");
  const started = useRef(false);

  useEffect(() => {
    if (existing || started.current) return;
    started.current = true;
    void workflow.run({});
  }, [existing, workflow]);

  const output = (workflow.result?.output as Summary | undefined) ?? existing?.summary;
  const isFallback = workflow.result?.isFallback ?? existing?.isFallback;

  return (
    <div className="flex min-h-dvh flex-col px-5 py-6 md:px-10">
      <Logo />
      <main className="flex flex-1 items-center py-8">
        <div className="mx-auto w-full max-w-xl">
          <AnimatePresence mode="wait">
            {workflow.status === "error" ? (
              <motion.div key="error" initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-4">
                <h1 className="display text-[2.25rem]">Your workspace is ready.</h1>
                <ErrorNote message={`We saved your profile, but couldn't write a summary: ${workflow.error}`} code={workflow.errorCode} onRetry={() => void workflow.run({})} />
                <Button onClick={() => router.push("/app")}>Go to your dashboard <ArrowRight /></Button>
              </motion.div>
            ) : !output ? (
              <WorkflowProgress key="progress" state={workflow} title={`Setting up ${name}`} />
            ) : (
              <motion.div key="done" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
                <Sprout size={68} mood="happy" className="float-slow mb-4" />
                <h1 className="display text-[2.5rem]">Here&apos;s what we understand.</h1>
                <div className="mt-5"><PreviewBanner show={isFallback} /></div>
                <p className="prose-output mt-1 text-[0.9375rem]">{output.summary}</p>
                {output.known_gaps?.length ? (
                  <p className="text-muted-foreground mt-3 text-[0.8125rem]">Still unknown: {output.known_gaps.join(", ")}. You can add this any time in settings.</p>
                ) : null}
                <div className="panel mt-6 p-5">
                  <p className="section-label">Most useful next step</p>
                  <p className="mt-2 text-[0.9375rem] font-medium">{output.next_action.title}</p>
                  <p className="text-muted-foreground mt-1 text-[0.8125rem] leading-relaxed">{output.next_action.why}</p>
                  <div className="mt-4 flex flex-wrap gap-2">
                    {beginner && (
                      <Button onClick={() => router.push("/app/launch")}>
                        <Rocket /> Show me where to start
                      </Button>
                    )}
                    {websiteUrl && !beginner && (
                      <Button onClick={() => router.push(`/app/intelligence?url=${encodeURIComponent(websiteUrl)}`)}>
                        <Globe /> Audit my website
                      </Button>
                    )}
                    <Button variant={websiteUrl || beginner ? "outline" : "default"} onClick={() => router.push("/app")}>
                      <LayoutDashboard /> Go to dashboard
                    </Button>
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </main>
    </div>
  );
}
