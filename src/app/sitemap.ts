import type { MetadataRoute } from "next";
import { CASES } from "@/lib/cases";
import { siteUrl } from "@/lib/site";

/** Public, indexable routes: the marketing pages plus every case in the library. */
export default function sitemap(): MetadataRoute.Sitemap {
  const now = new Date();

  const pages: MetadataRoute.Sitemap = [
    { url: `${siteUrl}/`, lastModified: now, changeFrequency: "weekly", priority: 1 },
    { url: `${siteUrl}/cases`, lastModified: now, changeFrequency: "weekly", priority: 0.8 },
    { url: `${siteUrl}/practice`, lastModified: now, changeFrequency: "weekly", priority: 0.8 },
    { url: `${siteUrl}/live`, lastModified: now, changeFrequency: "weekly", priority: 0.7 },
    { url: `${siteUrl}/privacy`, lastModified: now, changeFrequency: "monthly", priority: 0.3 },
  ];

  const casePages: MetadataRoute.Sitemap = CASES.map((c) => ({
    url: `${siteUrl}/cases/${c.slug}`,
    lastModified: now,
    changeFrequency: "monthly",
    priority: 0.6,
  }));

  return [...pages, ...casePages];
}
