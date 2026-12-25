import { NextResponse } from "next/server";
import {
  exchangeCodeForProfile,
  isGoogleConfigured,
  verifyState,
} from "@/lib/auth/google";
import { establishSession } from "@/lib/auth/session";
import { createUser, findUserByEmail, findUserByGoogleId, updateUser } from "@/lib/db/repo";
import { requestOrigin } from "@/lib/api/http";
import { safeInternalPath } from "@/lib/utils";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const origin = requestOrigin(request);

  if (!isGoogleConfigured()) {
    return NextResponse.redirect(`${origin}/signin?error=google-unconfigured`);
  }

  const error = url.searchParams.get("error");
  if (error) {
    return NextResponse.redirect(`${origin}/signin?error=google-denied`);
  }

  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  if (!code || !state) {
    return NextResponse.redirect(`${origin}/signin?error=google-invalid`);
  }

  const verified = verifyState(state);
  if (!verified) {
    // A stale or tampered state means we cannot trust the return target.
    return NextResponse.redirect(`${origin}/signin?error=google-state`);
  }
  const returnTo = safeInternalPath(verified.returnTo, "/dashboard");

  try {
    const profile = await exchangeCodeForProfile(code, origin);

    const existingByGoogle = await findUserByGoogleId(profile.sub);
    if (existingByGoogle) {
      await establishSession(existingByGoogle.id, request.headers.get("user-agent") ?? undefined);
      return NextResponse.redirect(`${origin}${returnTo}`);
    }

    const existingByEmail = await findUserByEmail(profile.email);
    if (existingByEmail) {
      // Link the Google identity to the existing account rather than creating a
      // second account for the same address.
      await updateUser(existingByEmail.id, { googleId: profile.sub });
      await establishSession(existingByEmail.id, request.headers.get("user-agent") ?? undefined);
      return NextResponse.redirect(`${origin}${returnTo}`);
    }

    const user = await createUser({
      email: profile.email,
      name: profile.name,
      provider: "google",
      googleId: profile.sub,
    });
    await establishSession(user.id, request.headers.get("user-agent") ?? undefined);
    return NextResponse.redirect(`${origin}${returnTo}`);
  } catch (err) {
    console.error("[benchroom] google callback failed", err);
    return NextResponse.redirect(`${origin}/signin?error=google-failed`);
  }
}
