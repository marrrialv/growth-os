import Link from "next/link";
import { Logo } from "@/components/logo";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid min-h-dvh lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <div className="flex flex-col px-6 py-6 md:px-10">
        <Link href="/" className="w-fit" aria-label="Growth OS home"><Logo /></Link>
        <main className="flex flex-1 items-center justify-center py-10">
          <div className="w-full max-w-[22rem]">{children}</div>
        </main>
      </div>
      <aside className="bg-charcoal grid-lines relative m-3 hidden flex-col justify-end overflow-hidden rounded-[1.5rem] p-12 lg:flex">
        <p className="display text-on-charcoal max-w-md text-[2.75rem]">Your business has room to grow.</p>
        <p className="text-on-charcoal-muted mt-4 max-w-sm leading-relaxed">
          Audit your site, see what&apos;s holding you back, and turn it into a plan you can finish.
        </p>
      </aside>
    </div>
  );
}
