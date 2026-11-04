import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { Logo } from "@/components/logo";
import { cn } from "@/lib/utils";

/** The signature primary action: a label with the arrow set in its own inset box. */
export function ArrowLink({
  href,
  children,
  tone = "ivory",
  className,
}: {
  href: string;
  children: React.ReactNode;
  tone?: "ivory" | "forest" | "charcoal";
  className?: string;
}) {
  const tones = {
    ivory: "bg-on-charcoal text-charcoal hover:bg-white [&_.box]:bg-charcoal [&_.box]:text-on-charcoal",
    forest: "bg-primary text-primary-foreground hover:bg-forest-ink [&_.box]:bg-primary-foreground/15",
    charcoal: "bg-charcoal text-on-charcoal hover:bg-charcoal-soft [&_.box]:bg-on-charcoal/12",
  };
  return (
    <Link
      href={href}
      className={cn(
        "group inline-flex h-12 items-center gap-4 rounded-[0.8rem] pr-1.5 pl-5 text-[0.9375rem] font-medium transition-[background-color,transform] duration-200 active:scale-[0.985]",
        tones[tone],
        className,
      )}
    >
      {children}
      <span className="box flex size-9 items-center justify-center rounded-[0.55rem] transition-transform duration-300 ease-[var(--ease-out-soft)] group-hover:translate-x-0.5">
        <ArrowRight className="size-4" />
      </span>
    </Link>
  );
}

export function SiteNav({ onDark = false }: { onDark?: boolean }) {
  const link = cn(
    "rounded-md px-3 py-1.5 text-sm transition-colors",
    onDark ? "text-on-charcoal-muted hover:text-on-charcoal" : "text-muted-foreground hover:text-foreground",
  );
  return (
    <header className={cn("relative z-20", onDark ? "text-on-charcoal" : "text-foreground")}>
      <nav className="mx-auto flex h-[4.5rem] max-w-6xl items-center justify-between px-5 md:px-8" aria-label="Main">
        <Link href="/" aria-label="Growth OS home">
          <Logo onDark={onDark} />
        </Link>
        <div className="hidden items-center md:flex">
          <Link href="/features" className={link}>Features</Link>
          <Link href="/pricing" className={link}>Pricing</Link>
          <Link href="/#faq" className={link}>FAQ</Link>
        </div>
        <div className="flex items-center gap-1.5">
          <Link href="/login" className={link}>Log in</Link>
          <Link
            href="/signup"
            className={cn(
              "inline-flex h-9 items-center rounded-lg px-3.5 text-sm font-medium transition-colors active:scale-[0.985]",
              onDark ? "bg-on-charcoal text-charcoal hover:bg-white" : "bg-charcoal text-on-charcoal hover:bg-charcoal-soft",
            )}
          >
            Start free
          </Link>
        </div>
      </nav>
    </header>
  );
}

export function SiteFooter() {
  const columns = [
    { title: "Product", links: [["Features", "/features"], ["Pricing", "/pricing"], ["FAQ", "/#faq"]] },
    { title: "Get started", links: [["Create an account", "/signup"], ["Log in", "/login"]] },
  ];
  return (
    <footer className="border-t">
      <div className="mx-auto flex max-w-6xl flex-col justify-between gap-10 px-5 py-14 md:flex-row md:px-8">
        <div className="max-w-xs">
          <Logo />
          <p className="text-muted-foreground mt-3 text-sm leading-relaxed">
            A growth workspace for online businesses. Understand what&apos;s holding you back, then do something about it.
          </p>
        </div>
        <div className="flex gap-16">
          {columns.map((column) => (
            <div key={column.title}>
              <p className="section-label">{column.title}</p>
              <ul className="mt-3 space-y-2">
                {column.links.map(([label, href]) => (
                  <li key={href}>
                    <Link href={href} className="text-sm transition-colors hover:text-primary">{label}</Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </div>
      <div className="text-muted-foreground mx-auto max-w-6xl border-t px-5 py-5 text-xs md:px-8">
        © {new Date().getFullYear()} Growth OS
      </div>
    </footer>
  );
}
