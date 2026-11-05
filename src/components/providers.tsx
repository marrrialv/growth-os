"use client";

import { MotionConfig } from "motion/react";
import { Toaster } from "sonner";
import { CookieConsent } from "@/components/cookie-consent";
import { TooltipProvider } from "@/components/ui/tooltip";

export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <MotionConfig reducedMotion="user" transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}>
      <TooltipProvider delay={300}>
        {children}
        <CookieConsent />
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
