import { z } from "zod";
import { getCurrentUser } from "@/lib/auth/session";
import {
  deleteMootSession,
  getMootSession,
  getScorecardBySession,
  listTurns,
  updateMootSession,
} from "@/lib/db/repo";
import { notFound, ok, readJson, serverError, unauthorized } from "@/lib/api/http";
import { presentationSchema } from "@/lib/api/schemas";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_request: Request, ctx: Ctx) {
  const user = await getCurrentUser();
  if (!user) return unauthorized();

  const { id } = await ctx.params;
  try {
    const session = await getMootSession(id);
    if (!session || session.userId !== user.id) return notFound("That session does not exist.");

    const [turns, scorecard] = await Promise.all([
      listTurns(id),
      getScorecardBySession(id),
    ]);

    return ok({ session, turns, scorecard });
  } catch (err) {
    return serverError(err, "session read");
  }
}

const patchSchema = z.object({
  notes: z.string().max(20000).optional(),
  elapsedSeconds: z.number().min(0).max(60 * 60 * 12).optional(),
  status: z.enum(["active", "completed", "abandoned"]).optional(),
  presentation: presentationSchema.nullable().optional(),
});

export async function PATCH(request: Request, ctx: Ctx) {
  const user = await getCurrentUser();
  if (!user) return unauthorized();

  const { id } = await ctx.params;
  const parsed = await readJson(request, patchSchema);
  if (!parsed.ok) return parsed.response;

  try {
    const session = await getMootSession(id);
    if (!session || session.userId !== user.id) return notFound("That session does not exist.");

    const updated = await updateMootSession(id, {
      ...(parsed.data.notes !== undefined ? { notes: parsed.data.notes } : {}),
      ...(parsed.data.elapsedSeconds !== undefined
        ? { elapsedSeconds: parsed.data.elapsedSeconds }
        : {}),
      ...(parsed.data.status ? { status: parsed.data.status } : {}),
      ...(parsed.data.presentation !== undefined
        ? { presentation: parsed.data.presentation ?? undefined }
        : {}),
    });

    return ok({ session: updated });
  } catch (err) {
    return serverError(err, "session update");
  }
}

export async function DELETE(_request: Request, ctx: Ctx) {
  const user = await getCurrentUser();
  if (!user) return unauthorized();

  const { id } = await ctx.params;
  try {
    const session = await getMootSession(id);
    if (!session || session.userId !== user.id) return notFound("That session does not exist.");
    await deleteMootSession(id);
    return ok({ deleted: true });
  } catch (err) {
    return serverError(err, "session delete");
  }
}
