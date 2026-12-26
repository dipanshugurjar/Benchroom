/**
 * The canonical public origin of this deployment.
 *
 * Set `NEXT_PUBLIC_SITE_URL` (e.g. `https://benchroom.vercel.app`) in the host's
 * environment so canonical links, the sitemap and Open Graph tags all point at
 * the real domain. On Vercel the platform's own URL is used as a fallback, and
 * locally it falls back to localhost. Always returned without a trailing slash.
 */
export const siteUrl = (
  process.env.NEXT_PUBLIC_SITE_URL ??
  (process.env.VERCEL_PROJECT_PRODUCTION_URL
    ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
    : process.env.VERCEL_URL
      ? `https://${process.env.VERCEL_URL}`
      : "http://localhost:3000")
).replace(/\/+$/, "");
