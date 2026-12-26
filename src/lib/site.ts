/**
 * Absolute base URL of the deployed site.
 *
 * Resolution order:
 *   1. NEXT_PUBLIC_SITE_URL  — set this to force a canonical origin.
 *   2. Vercel's own env vars — set automatically on every Vercel deployment.
 *   3. localhost             — local development fallback.
 */
export function siteUrl(): string {
  const explicit = process.env.NEXT_PUBLIC_SITE_URL;
  if (explicit) return explicit.replace(/\/+$/, "");

  const vercel = process.env.VERCEL_PROJECT_PRODUCTION_URL ?? process.env.VERCEL_URL;
  if (vercel) return `https://${vercel}`;

  return "http://localhost:3000";
}
