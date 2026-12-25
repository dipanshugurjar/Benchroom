import { getCurrentUser } from "@/lib/auth/session";
import { erasePracticeHistory } from "@/lib/db/repo";
import { ok, serverError, unauthorized } from "@/lib/api/http";

export const dynamic = "force-dynamic";

/** Deletes all practice history but keeps the account, bookmarks and settings. */
export async function DELETE() {
  const user = await getCurrentUser();
  if (!user) return unauthorized();

  try {
    await erasePracticeHistory(user.id);
    return ok({ cleared: true });
  } catch (err) {
    return serverError(err, "history deletion");
  }
}
