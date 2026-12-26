import type { MetadataRoute } from "next";
import { siteUrl } from "@/lib/site";

export default function robots(): MetadataRoute.Robots {
  const base = siteUrl();
  return {
    rules: [
      // Private or per-user surfaces are kept out of the index.
      {
        userAgent: "*",
        allow: "/",
        disallow: ["/dashboard", "/account", "/results", "/reset"],
      },
    ],
    sitemap: `${base}/sitemap.xml`,
    host: base,
  };
}
