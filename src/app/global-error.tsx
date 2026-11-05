"use client";

import * as Sentry from "@sentry/nextjs";
import { useEffect } from "react";

/** Shown if the root layout itself fails, so it can't rely on the app's styles or fonts. */
export default function GlobalError({ error }: { error: Error & { digest?: string } }) {
  useEffect(() => {
    Sentry.captureException(error);
  }, [error]);
  return (
    <html lang="en">
      <body style={{ margin: 0, minHeight: "100dvh", display: "flex", alignItems: "center", justifyContent: "center", background: "#0a0f0b", color: "#eef2e6", fontFamily: "system-ui, sans-serif", textAlign: "center", padding: 24 }}>
        <main>
          <title>Something went wrong · Growth OS</title>
          <h1 style={{ fontSize: 28, margin: 0 }}>Something went wrong</h1>
          <p style={{ color: "#a3ad97", lineHeight: 1.5 }}>That&apos;s on our side, and your saved work is safe.</p>
          {/* A full reload, because the app itself failed to start. */}
          {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
          <a href="/" style={{ color: "#b8f24e" }}>Reload Growth OS</a>
        </main>
      </body>
    </html>
  );
}
