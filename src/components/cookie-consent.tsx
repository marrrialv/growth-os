"use client";

import Link from "next/link";
import posthog from "posthog-js";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { analyticsEnabled } from "@/lib/legal";

const STORAGE_KEY = "gos-analytics-consent";
const OPEN_EVENT = "gos-open-cookie-settings";

let started = false;

/** Analytics never loads until someone accepts it. */
function startAnalytics() {
  const key = process.env.NEXT_PUBLIC_POSTHOG_KEY;
  if (!key) return;
  if (started) {
    posthog.opt_in_capturing();
    return;
  }
  started = true;
  posthog.init(key, {
    api_host: process.env.NEXT_PUBLIC_POSTHOG_HOST || "https://us.i.posthog.com",
    capture_pageview: "history_change",
    person_profiles: "identified_only",
    // Screens hold private business data, so sessions are never recorded.
    disable_session_recording: true,
  });
}

/** Only shown when analytics is configured. Without it, the site uses no optional cookies. */
export function CookieConsent() {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!analyticsEnabled) return;
    const saved = window.localStorage.getItem(STORAGE_KEY);
    if (saved === "accepted") startAnalytics();
    // The choice lives in the browser, so it can only be read after hydration.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    else if (saved !== "declined") setOpen(true);
    const reopen = () => setOpen(true);
    window.addEventListener(OPEN_EVENT, reopen);
    return () => window.removeEventListener(OPEN_EVENT, reopen);
  }, []);

  if (!open) return null;

  const choose = (choice: "accepted" | "declined") => {
    window.localStorage.setItem(STORAGE_KEY, choice);
    if (choice === "accepted") startAnalytics();
    else if (started) posthog.opt_out_capturing();
    setOpen(false);
  };

  return (
    <div role="dialog" aria-label="Cookie choices" className="bg-popover fixed inset-x-3 bottom-3 z-50 rounded-xl border p-4 shadow-[var(--shadow-float)] sm:right-auto sm:max-w-sm" data-no-print>
      <p className="text-[0.8125rem] leading-relaxed">
        Can we use analytics cookies to see how Growth OS is used? They&apos;re optional, and only help us improve the product. <Link href="/privacy" className="underline underline-offset-2">Privacy Policy</Link>
      </p>
      <div className="mt-3 flex gap-2">
        <Button size="sm" variant="outline" className="flex-1" onClick={() => choose("accepted")}>Accept</Button>
        <Button size="sm" variant="outline" className="flex-1" onClick={() => choose("declined")}>Decline</Button>
      </div>
    </div>
  );
}

export function CookieSettingsLink({ className }: { className?: string }) {
  return (
    <button type="button" className={className ?? "underline underline-offset-2"} onClick={() => window.dispatchEvent(new Event(OPEN_EVENT))}>
      Cookie settings
    </button>
  );
}
