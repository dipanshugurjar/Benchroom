import { forbidden, notFound, ok, readJson, serverError } from "@/lib/api/http";
import { liveSeatSchema } from "@/lib/api/schemas";
import { getLiveRoom } from "@/lib/live/repo";
import { askBench, authenticate } from "@/lib/live/service";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

/** Ask the bench to press a point in the light of what has been said so far. */
export async function POST(request: Request, ctx: Ctx) {
  const { id } = await ctx.params;
  const parsed = await readJson(request, liveSeatSchema);
  if (!parsed.ok) return parsed.response;

  try {
    const room = await getLiveRoom(id);
    if (!room) return notFound("That moot room does not exist.");
    const me = authenticate(room, parsed.data.participantId, parsed.data.secret);
    if (!me) return forbidden("That seat is not yours.");

    const result = await askBench(id, me);
    return ok({ message: result?.message ?? null, engine: result?.engine ?? room.engine });
  } catch (err) {
    return serverError(err, "live bench interject");
  }
}
