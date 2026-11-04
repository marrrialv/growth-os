import Link from "next/link";
import { Logo } from "@/components/logo";
import { GrowthField } from "@/components/marketing/fx";
import { Sprout } from "@/components/sprout";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid min-h-dvh lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <div className="flex flex-col px-6 py-6 md:px-10">
        <Link href="/" className="w-fit" aria-label="Growth OS home"><Logo /></Link>
        <main className="flex flex-1 items-center justify-center py-10">
          <div className="w-full max-w-[22rem]">{children}</div>
        </main>
      </div>
      <aside className="bg-card relative m-3 hidden flex-col justify-between overflow-hidden rounded-[1.5rem] border p-12 lg:flex">
        <div className="relative z-10">
          <Sprout size={72} mood="happy" className="float-slow mb-6" />
          <p className="display max-w-md text-[3.25rem]">Your business has room to <span className="text-primary text-glow">grow.</span></p>
          <p className="text-muted-foreground mt-4 max-w-sm leading-relaxed">Audit your site, see what&apos;s holding you back, and turn it into a plan you can finish.</p>
        </div>
        <div className="absolute inset-x-0 bottom-0 h-1/2"><GrowthField /></div>
      </aside>
    </div>
  );
}
