import { z } from "zod";
import { getCurrentUser, getCurrentPublicUser } from "@/lib/auth/session";
import { toPublicUser, updateUser } from "@/lib/db/repo";
import { badRequest, ok, readJson, serverError, unauthorized } from "@/lib/api/http";
import {
  AI_ROLES,
  DIFFICULTIES,
  PRACTICE_MODES,
  type AiRole,
  type Difficulty,
  type PracticeMode,
} from "@/lib/types";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const user = await getCurrentPublicUser();
    return ok({ user });
  } catch (err) {
    return serverError(err, "session lookup");
  }
}

const patchSchema = z.object({
  name: z.string().trim().min(1).max(80).optional(),
  preferences: z
    .object({
      theme: z.enum(["system", "light", "dark"]).optional(),
      hideJudgmentWhilePractising: z.boolean().optional(),
      defaultDifficulty: z.string().optional(),
      defaultMode: z.string().optional(),
      defaultAiRole: z.string().optional(),
    })
    .optional(),
});

export async function PATCH(request: Request) {
  const current = await getCurrentUser();
  if (!current) return unauthorized();

  const parsed = await readJson(request, patchSchema);
  if (!parsed.ok) return parsed.response;

  const { name, preferences } = parsed.data;

  const cleanPrefs: Record<string, unknown> = {};
  if (preferences?.theme) cleanPrefs.theme = preferences.theme;
  if (typeof preferences?.hideJudgmentWhilePractising === "boolean") {
    cleanPrefs.hideJudgmentWhilePractising = preferences.hideJudgmentWhilePractising;
  }
  if (preferences?.defaultDifficulty) {
    if (!(DIFFICULTIES as readonly string[]).includes(preferences.defaultDifficulty)) {
      return badRequest("That difficulty level is not valid.");
    }
    cleanPrefs.defaultDifficulty = preferences.defaultDifficulty as Difficulty;
  }
  if (preferences?.defaultMode) {
    if (!(PRACTICE_MODES as readonly string[]).includes(preferences.defaultMode)) {
      return badRequest("That practice mode is not valid.");
    }
    cleanPrefs.defaultMode = preferences.defaultMode as PracticeMode;
  }
  if (preferences?.defaultAiRole) {
    if (!(AI_ROLES as readonly string[]).includes(preferences.defaultAiRole)) {
      return badRequest("That courtroom role is not valid.");
    }
    cleanPrefs.defaultAiRole = preferences.defaultAiRole as AiRole;
  }

  try {
    const updated = await updateUser(current.id, {
      ...(name ? { name } : {}),
      preferences: cleanPrefs,
    });
    if (!updated) return unauthorized();
    return ok({ user: toPublicUser(updated) });
  } catch (err) {
    return serverError(err, "preferences update");
  }
}
