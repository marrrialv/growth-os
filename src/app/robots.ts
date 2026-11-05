import type { MetadataRoute } from "next";
import { publicEnv } from "@/lib/env";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{ userAgent: "*", allow: "/", disallow: ["/app", "/onboarding", "/api", "/invite", "/share"] }],
    sitemap: `${publicEnv.appUrl}/sitemap.xml`,
  };
}
