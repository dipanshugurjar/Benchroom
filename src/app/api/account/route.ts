import { NextResponse } from "next/server";
import { destroySession, getCurrentUser } from "@/lib/auth/session";
import { eraseUser, exportUserData } from "@/lib/db/repo";
import { ok, serverError, unauthorized } from "@/lib/api/http";

export const dynamic = "force-dynamic";

/** Full export of everything Benchroom holds for the signed-in account. */
export async function GET() {
  const user = await getCurrentUser();
  if (!user) return unauthorized();

  try {
    const data = await exportUserData(user.id);
    return NextResponse.json(data, {
      headers: {
        "Content-Disposition": `attachment; filename="benchroom-export-${user.id}.json"`,
      },
    });
  } catch (err) {
    return serverError(err, "account export");
  }
}

/** Irreversible account deletion: every record Benchroom holds is removed. */
export async function DELETE() {
  const user = await getCurrentUser();
  if (!user) return unauthorized();

  try {
    await eraseUser(user.id);
    await destroySession();
    return ok({ deleted: true });
  } catch (err) {
    return serverError(err, "account deletion");
  }
}
