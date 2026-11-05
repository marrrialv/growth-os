import type { Metadata } from "next";
import Link from "next/link";
import { Sprout } from "@/components/sprout";
import { buttonVariants } from "@/components/ui/button";

export const metadata: Metadata = { title: "Page not found", robots: { index: false } };

export default function NotFound() {
  return (
    <main id="main" className="flex min-h-dvh flex-col items-center justify-center px-6 text-center">
      <Sprout size={84} mood="think" className="float-slow" />
      <h1 className="display mt-5 text-[2.5rem]">We can&apos;t find that page</h1>
      <p className="text-muted-foreground mt-2 max-w-md leading-relaxed">The address may be wrong, or the page may have moved. If someone shared this link with you, it may have expired or been turned off.</p>
      <div className="mt-6 flex flex-wrap justify-center gap-2">
        <Link href="/" className={buttonVariants()}>Go to the homepage</Link>
        <Link href="/support" className={buttonVariants({ variant: "outline" })}>Get help</Link>
      </div>
    </main>
  );
}
