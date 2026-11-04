"use client";

import { MotionConfig } from "motion/react";
import posthog from "posthog-js";
import { useEffect } from "react";
import { Toaster } from "sonner";
import { TooltipProvider } from "@/components/ui/tooltip";

let posthogStarted = false;

export function Providers({ children }: { children: React.ReactNode }) {
  useEffect(() => {
    const key = process.env.NEXT_PUBLIC_POSTHOG_KEY;
    if (key && !posthogStarted) {
      posthogStarted = true;
      posthog.init(key, {
        api_host: process.env.NEXT_PUBLIC_POSTHOG_HOST || "https://us.i.posthog.com",
        capture_pageview: "history_change",
        person_profiles: "identified_only",
      });
    }
  }, []);

  return (
    <MotionConfig reducedMotion="user" transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}>
      <TooltipProvider delay={300}>
        {children}
        <Toaster
          position="bottom-right"
          toastOptions={{
            style: {
              background: "var(--popover)",
              border: "1px solid var(--border)",
              color: "var(--foreground)",
              borderRadius: "var(--radius)",
              fontSize: "0.8125rem",
              boxShadow: "var(--shadow-float)",
            },
          }}
        />
      </TooltipProvider>
    </MotionConfig>
  );
}
