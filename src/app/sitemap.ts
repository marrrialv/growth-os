import type { MetadataRoute } from "next";
import { publicEnv } from "@/lib/env";

export default function sitemap(): MetadataRoute.Sitemap {
  return ["", "/features", "/pricing", "/signup", "/login", "/support", "/terms", "/privacy"].map((path) => ({ url: `${publicEnv.appUrl}${path}`, changeFrequency: "monthly", priority: path === "" ? 1 : 0.6 }));
}
