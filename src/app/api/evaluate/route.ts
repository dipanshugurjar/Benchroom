import { z } from "zod";
import { getCurrentUser } from "@/lib/auth/session";
import { getCase } from "@/lib/cases";
import { badRequest, ok, readJson, serverError, unauthorized } from "@/lib/api/http";
import { practiceConfigSchema, presentationSchema, turnSchema } from "@/lib/api/schemas";
import { finishSession, guestEvaluate } from "@/lib/session/runtime";
import type { PresentationMetrics, Turn } from "@/lib/types";

export const dynamic = "force-dynamic";

/**
 * Produces the scorecard. Signed in: `{ sessionId, elapsedSeconds }` and the
 * transcript is read from storage. Guest: the transcript is supplied in the body
 * and nothing is stored.
 */

const schema = z.object({
  sessionId: z.string().optional(),
  elapsedSeconds: z.number().min(0).max(60 * 60 * 12).default(0),
  notes: z.string().max(20000).optional(),
  presentation: presentationSchema.nullable().optional(),
  config: practiceConfigSchema.optional(),
  transcript: z.array(turnSchema).max(600).optional(),
});

export async function POST(request: Request) {
  const parsed = await readJson(request, schema);
  if (!parsed.ok) return parsed.response;

  const { sessionId, elapsedSeconds, notes, presentation } = parsed.data;

  try {
    if (sessionId) {
      const user = await getCurrentUser();
      if (!user) return unauthorized();
      const result = await finishSession(user.id, sessionId, {
        elapsedSeconds,
        notes,
        presentation: (presentation ?? undefined) as PresentationMetrics | undefined,
      });
      if (!result) return badRequest("That session does not exist, or it is not yours.");
      return ok({
        scorecard: result.scorecard,
        session: result.session,
        persisted: true,
      });
    }

    const { config, transcript } = parsed.data;
    if (!config || !transcript) {
      return badRequest(
        "A practice configuration and the transcript are required when no session is being saved.",
      );
    }

    const mootCase = getCase(config.caseSlug);
    if (!mootCase) return badRequest("That case is not in the Benchroom library.");

    const scorecard = await guestEvaluate({
      config,
      transcript: transcript as unknown as Turn[],
      elapsedSeconds,
      notes,
      presentation: (presentation ?? undefined) as PresentationMetrics | undefined,
    });

    return ok({ scorecard, session: null, persisted: false });
  } catch (err) {
    return serverError(err, "evaluation");
  }
}
