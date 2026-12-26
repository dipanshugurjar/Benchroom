import { forbidden, notFound, ok, serverError } from "@/lib/api/http";
import { getLiveRoom } from "@/lib/live/repo";
import { authenticate, pollRoom } from "@/lib/live/service";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

/**
 * The one endpoint a seated client keeps hitting. It returns the room state,
 * the full transcript so far, and any WebRTC signals addressed to this seat
 * since `afterSeq`. Presence is refreshed as a side effect.
 */
export async function GET(request: Request, ctx: Ctx) {
  const { id } = await ctx.params;
  const url = new URL(request.url);
  const participantId = url.searchParams.get("participantId");
  const secret = url.searchParams.get("secret");
  const afterSeq = Number(url.searchParams.get("afterSeq") ?? "0") || 0;

  try {
    const room = await getLiveRoom(id);
    if (!room) return notFound("That moot room does not exist.");
    const me = authenticate(room, participantId, secret);
    if (!me) return forbidden("That seat is not yours.");

    const result = await pollRoom(id, me.id, afterSeq);
    if (!result) return notFound("That moot room does not exist.");
    return ok(result);
  } catch (err) {
    return serverError(err, "live room poll");
  }
}
