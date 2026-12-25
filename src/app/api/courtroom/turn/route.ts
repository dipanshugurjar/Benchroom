import { z } from "zod";
import { getCurrentUser } from "@/lib/auth/session";
import { getCase } from "@/lib/cases";
import { badRequest, ok, readJson, serverError, unauthorized } from "@/lib/api/http";
import { turnConfigSchema, turnSchema } from "@/lib/api/schemas";
import { advanceSession, guestTurn } from "@/lib/session/runtime";
import { PRACTICE_MODES, type Turn } from "@/lib/types";

export const dynamic = "force-dynamic";

/**
 * One exchange in the courtroom.
 *
 * Signed in: send `{ sessionId, userText }` and the transcript is persisted.
 * Guest: send `{ config, history, coveredIssueIds, userText }` and nothing is
 * written to storage — the transcript lives only in the browser.
 */

const schema = z.object({
  sessionId: z.string().optional(),
  userText: z.string().trim().min(1, "Say something before the bench.").max(8000),
  mode: z.enum(["text", "voice"]).default("text"),
  config: turnConfigSchema.extend({ mode: z.enum(PRACTICE_MODES) }).optional(),
  history: z.array(turnSchema).max(400).optional(),
  coveredIssueIds: z.array(z.string()).optional(),
});

export async function POST(request: Request) {
  const parsed = await readJson(request, schema);
  if (!parsed.ok) return parsed.response;

  const { sessionId, userText, mode, config, history, coveredIssueIds } = parsed.data;

  try {
    if (sessionId) {
      const user = await getCurrentUser();
      if (!user) return unauthorized();
      const result = await advanceSession(user.id, sessionId, userText, mode);
      if (!result) return badRequest("That session does not exist, or it is not yours.");
      return ok(result);
    }

    if (!config || !history) {
      return badRequest(
        "A practice configuration and the conversation so far are required when no session is being saved.",
      );
    }

    const mootCase = getCase(config.caseSlug);
    if (!mootCase) return badRequest("That case is not in the Benchroom library.");
    if (!mootCase.roles.includes(config.userRole)) {
      return badRequest("That role does not arise on the facts of this case.");
    }

    const result = await guestTurn({
      config,
      history: history as unknown as Turn[],
      coveredIssueIds: coveredIssueIds ?? [],
      userText,
    });
    return ok(result);
  } catch (err) {
    return serverError(err, "courtroom turn");
  }
}
