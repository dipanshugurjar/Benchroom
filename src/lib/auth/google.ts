import crypto from "node:crypto";

/**
 * Google sign-in (OAuth 2.0 authorisation code flow).
 *
 * Optional: enabled only when GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET are both
 * present. The client secret never leaves the server; the browser only ever
 * receives a redirect URL and an opaque, signed state value.
 */

const AUTH_ENDPOINT = "https://accounts.google.com/o/oauth2/v2/auth";
const TOKEN_ENDPOINT = "https://oauth2.googleapis.com/token";
const USERINFO_ENDPOINT = "https://openidconnect.googleapis.com/v1/userinfo";

export function isGoogleConfigured(): boolean {
  return Boolean(
    process.env.GOOGLE_CLIENT_ID?.trim() && process.env.GOOGLE_CLIENT_SECRET?.trim(),
  );
}

function secret(): string {
  return (
    process.env.AUTH_SECRET?.trim() ||
    process.env.BENCHROOM_AUTH_SECRET?.trim() ||
    // Development fallback: keeps signing stable across restarts. In production
    // AUTH_SECRET must be set, or sessions and OAuth state are not portable.
    "benchroom-development-secret-change-me"
  );
}

export function usingFallbackSecret(): boolean {
  return !(
    process.env.AUTH_SECRET?.trim() || process.env.BENCHROOM_AUTH_SECRET?.trim()
  );
}

export function redirectUri(origin: string): string {
  return process.env.GOOGLE_REDIRECT_URI?.trim() || `${origin}/api/auth/google/callback`;
}

export function signState(returnTo: string): string {
  const payload = JSON.stringify({
    n: crypto.randomBytes(16).toString("base64url"),
    r: returnTo,
    e: Date.now() + 10 * 60 * 1000,
  });
  const body = Buffer.from(payload).toString("base64url");
  const mac = crypto.createHmac("sha256", secret()).update(body).digest("base64url");
  return `${body}.${mac}`;
}

export function verifyState(state: string): { returnTo: string } | null {
  const [body, mac] = state.split(".");
  if (!body || !mac) return null;
  const expected = crypto.createHmac("sha256", secret()).update(body).digest("base64url");
  const a = Buffer.from(mac);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as {
      r: string;
      e: number;
    };
    if (typeof parsed.e !== "number" || parsed.e < Date.now()) return null;
    return { returnTo: typeof parsed.r === "string" ? parsed.r : "/dashboard" };
  } catch {
    return null;
  }
}

export function buildAuthUrl(origin: string, state: string): string {
  const params = new URLSearchParams({
    client_id: process.env.GOOGLE_CLIENT_ID!.trim(),
    redirect_uri: redirectUri(origin),
    response_type: "code",
    scope: "openid email profile",
    state,
    access_type: "online",
    prompt: "select_account",
  });
  return `${AUTH_ENDPOINT}?${params.toString()}`;
}

export interface GoogleProfile {
  sub: string;
  email: string;
  name: string;
  emailVerified: boolean;
}

export async function exchangeCodeForProfile(
  code: string,
  origin: string,
): Promise<GoogleProfile> {
  const tokenRes = await fetch(TOKEN_ENDPOINT, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: process.env.GOOGLE_CLIENT_ID!.trim(),
      client_secret: process.env.GOOGLE_CLIENT_SECRET!.trim(),
      redirect_uri: redirectUri(origin),
      grant_type: "authorization_code",
    }),
    cache: "no-store",
  });

  if (!tokenRes.ok) {
    throw new Error(`Google token exchange failed (${tokenRes.status})`);
  }

  const tokens = (await tokenRes.json()) as { access_token?: string };
  if (!tokens.access_token) throw new Error("Google did not return an access token");

  const profileRes = await fetch(USERINFO_ENDPOINT, {
    headers: { Authorization: `Bearer ${tokens.access_token}` },
    cache: "no-store",
  });
  if (!profileRes.ok) {
    throw new Error(`Google profile request failed (${profileRes.status})`);
  }

  const profile = (await profileRes.json()) as {
    sub?: string;
    email?: string;
    name?: string;
    email_verified?: boolean;
  };

  if (!profile.sub || !profile.email) {
    throw new Error("Google profile was missing an identifier or email address");
  }

  return {
    sub: profile.sub,
    email: profile.email,
    name: profile.name ?? profile.email.split("@")[0],
    emailVerified: Boolean(profile.email_verified),
  };
}
