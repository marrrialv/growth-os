import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { CookieSettingsLink } from "@/components/cookie-consent";
import { Logo } from "@/components/logo";
import { LEGAL, analyticsEnabled } from "@/lib/legal";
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

export function SiteNav() {
  const link = "text-muted-foreground hover:text-foreground rounded-lg px-3 py-1.5 text-sm transition-colors";
  return (
    <header className="sticky top-3 z-40 px-3">
      <nav className="bg-card/75 mx-auto flex h-14 max-w-5xl items-center justify-between rounded-2xl border pr-2 pl-4 shadow-[var(--shadow-float)] backdrop-blur-xl" aria-label="Main">
        <Link href="/" aria-label="Growth OS home" className="transition-transform duration-300 ease-[var(--ease-spring)] hover:-rotate-2 hover:scale-105">
          <Logo />
        </Link>
        <div className="hidden items-center md:flex">
          <Link href="/features" className={link}>Features</Link>
          <Link href="/pricing" className={link}>Pricing</Link>
          <Link href="/#faq" className={link}>FAQ</Link>
        </div>
        <div className="flex items-center gap-1">
          <Link href="/login" className={link}>Log in</Link>
          <Link href="/signup" className="bg-primary text-primary-foreground hover:bg-forest-ink inline-flex h-10 items-center rounded-xl px-4 text-sm font-medium transition-[background-color,transform] duration-200 active:scale-95">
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
    { title: "Help and legal", links: [["Help and support", "/support"], ["Terms of Service", "/terms"], ["Privacy Policy", "/privacy"]] },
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
        <div className="flex flex-wrap gap-x-16 gap-y-8">
          {columns.map((column) => (
            <div key={column.title}>
              <p className="section-label">{column.title}</p>
              <ul className="mt-3 space-y-2">
                {column.links.map(([label, href]) => (
                  <li key={href}>
                    <Link href={href} className="text-sm transition-colors hover:text-primary">{label}</Link>
                  </li>
                ))}
                {column.title === "Help and legal" && analyticsEnabled && <li><CookieSettingsLink className="text-sm transition-colors hover:text-primary" /></li>}
              </ul>
            </div>
          ))}
        </div>
      </div>
      <div className="text-muted-foreground mx-auto max-w-6xl border-t px-5 py-5 text-xs md:px-8">
        © {new Date().getFullYear()} {LEGAL.company.startsWith("[") ? "Growth OS" : LEGAL.company}
      </div>
    </footer>
  );
}
