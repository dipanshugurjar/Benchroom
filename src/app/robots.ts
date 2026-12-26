import type { MetadataRoute } from "next";
import { siteUrl } from "@/lib/site";

/**
 * Crawler policy. Public marketing and practice surfaces are open; private,
 * authenticated and per-room routes are excluded so search engines do not index
 * somebody's session, dashboard or live moot room.
 */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: [
          "/api/",
          "/courtroom",
          "/account",
          "/dashboard",
          "/results",
          "/reset",
          "/signin",
          "/signup",
          "/live/",
        ],
      },
    ],
    sitemap: `${siteUrl}/sitemap.xml`,
    host: siteUrl,
  };
}
