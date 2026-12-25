import { destroySession } from "@/lib/auth/session";
import { ok, serverError } from "@/lib/api/http";

export const dynamic = "force-dynamic";

export async function POST() {
  try {
    await destroySession();
    return ok({ signedOut: true });
  } catch (err) {
    return serverError(err, "logout");
  }
}
