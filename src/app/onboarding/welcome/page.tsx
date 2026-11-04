import type { Metadata } from "next";
import { OnboardingWelcome } from "@/components/app/onboarding-welcome";
import { requireWorkspace } from "@/lib/workspace";

export const metadata: Metadata = { title: "Welcome", robots: { index: false } };

export default async function WelcomePage() {
  const { business } = await requireWorkspace();
  const summary = business!.ai_summary;
  return (
    <OnboardingWelcome
      name={business!.name}
      websiteUrl={business!.website_url}
      beginner={business!.marketing_experience === "beginner"}
      existing={
        summary && business!.next_action
          ? {
              summary: { summary: summary.summary, positioning_read: summary.positioning_read, known_gaps: summary.known_gaps, next_action: business!.next_action },
              isFallback: Boolean(summary.is_fallback),
            }
          : null
      }
    />
  );
}
