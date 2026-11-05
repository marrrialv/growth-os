import { LEGAL } from "@/lib/legal";
import { SiteFooter, SiteNav } from "./site-chrome";

export function LegalPage({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <>
      <SiteNav />
      <main id="main" className="mx-auto max-w-3xl px-5 py-14 md:py-20">
        <h1 className="display text-[2.5rem] md:text-[3.25rem]">{title}</h1>
        <p className="text-muted-foreground mt-3 text-sm">Last updated {LEGAL.updated}</p>
        {!LEGAL.reviewed && (
          <p className="bg-amber-soft text-amber-ink mt-6 rounded-lg px-3.5 py-2.5 text-[0.8125rem] leading-relaxed" role="note">
            <strong className="font-medium">Draft.</strong> This hasn&apos;t been reviewed by a lawyer yet, and text in [brackets] still needs filling in.
          </p>
        )}
        <div className="legal-prose mt-8">{children}</div>
      </main>
      <SiteFooter />
    </>
  );
}

export function SupportEmail() {
  return LEGAL.supportEmail ? <a href={`mailto:${LEGAL.supportEmail}`}>{LEGAL.supportEmail}</a> : <>[your support email]</>;
}
