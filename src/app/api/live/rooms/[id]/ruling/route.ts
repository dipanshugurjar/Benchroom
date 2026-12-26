import { forbidden, notFound, ok, readJson, serverError } from "@/lib/api/http";
import { liveSeatSchema } from "@/lib/api/schemas";
import { getLiveRoom } from "@/lib/live/repo";
import { authenticate, buildRuling, endRoom, toPublicRoom } from "@/lib/live/service";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

/** Close the moot: the bench delivers its ruling and the room is ended. */
export async function POST(request: Request, ctx: Ctx) {
  const { id } = await ctx.params;
  const parsed = await readJson(request, liveSeatSchema);
  if (!parsed.ok) return parsed.response;

  try {
    const room = await getLiveRoom(id);
    if (!room) return notFound("That moot room does not exist.");
    const me = authenticate(room, parsed.data.participantId, parsed.data.secret);
    if (!me) return forbidden("That seat is not yours.");

    const ruling = await buildRuling(id);
    const updated = await endRoom(id, me.id, ruling);
    return ok({ room: updated ? toPublicRoom(updated) : null, ruling });
  } catch (err) {
    return serverError(err, "live room ruling");
  }
}
