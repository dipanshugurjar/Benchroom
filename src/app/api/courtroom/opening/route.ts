import { z } from "zod";
import { getCase } from "@/lib/cases";
import { badRequest, ok, readJson, serverError } from "@/lib/api/http";
import { turnConfigSchema } from "@/lib/api/schemas";
import { guestOpening } from "@/lib/session/runtime";
import { PRACTICE_MODES } from "@/lib/types";

export const dynamic = "force-dynamic";

/**
 * Opening turn for a session that is not being persisted (no account).
 * Signed-in sessions are created through POST /api/sessions, which produces the
 * opening turn at the same time.
 */

const schema = turnConfigSchema.extend({
  mode: z.enum(PRACTICE_MODES),
});

export async function POST(request: Request) {
  const parsed = await readJson(request, schema);
  if (!parsed.ok) return parsed.response;

  const config = parsed.data;
  const mootCase = getCase(config.caseSlug);
  if (!mootCase) return badRequest("That case is not in the Benchroom library.");
  if (!mootCase.roles.includes(config.userRole)) {
    return badRequest("That role does not arise on the facts of this case.");
  }

  try {
    const result = await guestOpening(config);
    return ok(result);
  } catch (err) {
    return serverError(err, "courtroom opening");
  }
}
