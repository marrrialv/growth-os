import type { MetadataRoute } from "next";
import { publicEnv } from "@/lib/env";

export default function sitemap(): MetadataRoute.Sitemap {
  return ["", "/pricing", "/signup", "/login"].map((path) => ({ url: `${publicEnv.appUrl}${path}`, changeFrequency: "monthly", priority: path === "" ? 1 : 0.6 }));
}
