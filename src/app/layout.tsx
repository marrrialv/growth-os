import type { Metadata } from "next";
import { GeistMono } from "geist/font/mono";
import { slideFontVariables } from "@/lib/creative/font-loaders";
import { GeistSans } from "geist/font/sans";
import { Bricolage_Grotesque } from "next/font/google";
import { Providers } from "@/components/providers";
import "./globals.css";

const bricolage = Bricolage_Grotesque({
  subsets: ["latin"],
  variable: "--font-bricolage",
  display: "swap",
  axes: ["opsz", "wdth"],
});

export const metadata: Metadata = {
  title: { default: "Growth OS: find exactly where your business can grow", template: "%s · Growth OS" },
  description:
    "Growth OS brings business intelligence, marketing, optimization and execution into one workspace for online businesses.",
  metadataBase: new URL(process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000"),
  openGraph: { type: "website", siteName: "Growth OS", title: "Growth OS: find exactly where your business can grow", description: "Audits, strategy, marketing, optimization, planning and measurement in one workspace that knows your business." },
  twitter: { card: "summary_large_image", title: "Growth OS", description: "Find exactly where your business can grow, then get it done." },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={`dark ${GeistSans.variable} ${GeistMono.variable} ${bricolage.variable} ${slideFontVariables}`}>
      <body className="min-h-dvh">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
