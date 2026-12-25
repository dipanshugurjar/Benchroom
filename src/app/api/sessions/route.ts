import { getCurrentUser } from "@/lib/auth/session";
import { listMootSessions, listScorecards } from "@/lib/db/repo";
import { getCase } from "@/lib/cases";
import { badRequest, ok, readJson, serverError, unauthorized } from "@/lib/api/http";
import { practiceConfigSchema } from "@/lib/api/schemas";
import { startSession } from "@/lib/session/runtime";

export const dynamic = "force-dynamic";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return unauthorized();

  try {
    const [sessions, scorecards] = await Promise.all([
      listMootSessions(user.id),
      listScorecards(user.id),
    ]);
    const bySession = new Map(scorecards.map((s) => [s.sessionId, s]));

    return ok({
      sessions: sessions.map((s) => ({
        id: s.id,
        status: s.status,
        engine: s.engine,
        providerLabel: s.providerLabel,
        startedAt: s.startedAt,
        endedAt: s.endedAt ?? null,
        elapsedSeconds: s.elapsedSeconds,
        config: s.config,
        caseSnapshot: s.caseSnapshot,
        coveredIssueCount: s.coveredIssueIds.length,
        scorecard: bySession.has(s.id)
          ? {
              overall: bySession.get(s.id)!.overall,
              scoredMax: bySession.get(s.id)!.scoredMax,
            }
          : null,
      })),
    });
  } catch (err) {
    return serverError(err, "session list");
  }
}

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return unauthorized();

  const parsed = await readJson(request, practiceConfigSchema);
  if (!parsed.ok) return parsed.response;

  const body = parsed.data;
  const mootCase = getCase(body.caseSlug);
  if (!mootCase) return badRequest("That case is not in the Benchroom library.");
  if (!mootCase.roles.includes(body.userRole)) {
    return badRequest("That role does not arise on the facts of this case.");
  }

  try {
    const result = await startSession(user.id, {
      caseSlug: body.caseSlug,
      userRole: body.userRole,
      aiRole: body.aiRole,
      difficulty: body.difficulty,
      mode: body.mode,
      durationMinutes: body.durationMinutes,
      hideJudgment: body.hideJudgment,
      cameraEnabled: body.mode === "voice-camera" && Boolean(body.cameraEnabled),
      recordingConsent: Boolean(body.recordingConsent),
    });

    return ok(
      { session: result.session, turns: result.turns, notice: result.notice },
      { status: 201 },
    );
  } catch (err) {
    return serverError(err, "session create");
  }
}
