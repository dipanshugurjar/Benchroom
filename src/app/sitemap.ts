import type { MetadataRoute } from "next";
import { CASES } from "@/lib/cases";
import { siteUrl } from "@/lib/site";

/** Public, indexable routes plus one entry per case in the library. */
export default function sitemap(): MetadataRoute.Sitemap {
  const base = siteUrl();
  const lastModified = new Date();

  const pages = ["", "/cases", "/practice", "/live", "/privacy"].map((route) => ({
    url: `${base}${route}`,
    lastModified,
    changeFrequency: "weekly" as const,
    priority: route === "" ? 1 : 0.7,
  }));

  const cases = CASES.map((c) => ({
    url: `${base}/cases/${c.slug}`,
    lastModified,
    changeFrequency: "monthly" as const,
    priority: 0.6,
  }));

  return [...pages, ...cases];
}
