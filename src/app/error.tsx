"use client";

import * as Sentry from "@sentry/nextjs";
import Link from "next/link";
import { useEffect } from "react";
import { Sprout } from "@/components/sprout";
import { Button, buttonVariants } from "@/components/ui/button";

export default function RootError({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  useEffect(() => {
    Sentry.captureException(error);
  }, [error]);
  return (
    <main id="main" className="flex min-h-dvh flex-col items-center justify-center px-6 text-center">
      <Sprout size={84} mood="think" />
      <h1 className="display mt-5 text-[2.5rem]">Something went wrong</h1>
      <p className="text-muted-foreground mt-2 max-w-md leading-relaxed">That&apos;s on our side, and your saved work is safe. Try again, and if it keeps happening, let us know.</p>
      <div className="mt-6 flex flex-wrap justify-center gap-2">
        <Button onClick={() => retry()}>Try again</Button>
        <Link href="/support" className={buttonVariants({ variant: "outline" })}>Get help</Link>
      </div>
    </main>
  );
}
