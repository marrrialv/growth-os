"use client";

import * as Sentry from "@sentry/nextjs";
import { AlertCircle } from "lucide-react";
import { useEffect } from "react";
import { Button } from "@/components/ui/button";

export default function AppError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    Sentry.captureException(error);
  }, [error]);
  return (
    <div className="flex flex-col items-center py-24 text-center">
      <span className="bg-clay-soft text-clay-ink flex size-10 items-center justify-center rounded-xl">
        <AlertCircle className="size-[1.125rem]" />
      </span>
      <h1 className="mt-4 text-base font-medium">This page didn&apos;t load</h1>
      <p className="text-muted-foreground mt-1 max-w-sm text-sm">Something went wrong on our side. Your saved work is safe. Try loading the page again.</p>
      <Button className="mt-5" onClick={reset}>Try again</Button>
    </div>
  );
}
