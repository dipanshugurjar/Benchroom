import { NextResponse } from "next/server";
import { buildAuthUrl, isGoogleConfigured, signState } from "@/lib/auth/google";
import { requestOrigin } from "@/lib/api/http";
import { safeInternalPath } from "@/lib/utils";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const origin = requestOrigin(request);
  const next = safeInternalPath(url.searchParams.get("next"), "/dashboard");

  if (!isGoogleConfigured()) {
    return NextResponse.redirect(`${origin}/signin?error=google-unconfigured`);
  }

  const state = signState(next);
  return NextResponse.redirect(buildAuthUrl(origin, state));
}
