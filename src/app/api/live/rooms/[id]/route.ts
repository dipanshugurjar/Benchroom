import { forbidden, notFound, ok, readJson, serverError } from "@/lib/api/http";
import { liveSeatSchema, liveSelfSchema } from "@/lib/api/schemas";
import { getLiveRoom } from "@/lib/live/repo";
import { authenticate, leaveRoom, patchSelf, toPublicRoom } from "@/lib/live/service";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

/** Read a room by its code — used by the invite landing page. */
export async function GET(_request: Request, ctx: Ctx) {
  const { id } = await ctx.params;
  try {
    const room = await getLiveRoom(id);
    if (!room) return notFound("That moot room does not exist.");
    return ok({ room: toPublicRoom(room) });
  } catch (err) {
    return serverError(err, "live room read");
  }
}

/** Update your own mic/camera flags so the other side sees them. */
export async function PATCH(request: Request, ctx: Ctx) {
  const { id } = await ctx.params;
  const parsed = await readJson(request, liveSelfSchema);
  if (!parsed.ok) return parsed.response;

  try {
    const room = await getLiveRoom(id);
    if (!room) return notFound("That moot room does not exist.");
    const me = authenticate(room, parsed.data.participantId, parsed.data.secret);
    if (!me) return forbidden("That seat is not yours.");

    const updated = await patchSelf(id, me.id, {
      micOn: parsed.data.micOn,
      cameraOn: parsed.data.cameraOn,
    });
    return ok({ room: updated ? toPublicRoom(updated) : null });
  } catch (err) {
    return serverError(err, "live room patch");
  }
}

/** Give up your seat and leave the courtroom. */
export async function DELETE(request: Request, ctx: Ctx) {
  const { id } = await ctx.params;
  const parsed = await readJson(request, liveSeatSchema);
  if (!parsed.ok) return parsed.response;

  try {
    const room = await getLiveRoom(id);
    if (!room) return notFound("That moot room does not exist.");
    const me = authenticate(room, parsed.data.participantId, parsed.data.secret);
    if (!me) return forbidden("That seat is not yours.");

    const updated = await leaveRoom(id, me.id);
    return ok({ room: updated ? toPublicRoom(updated) : null });
  } catch (err) {
    return serverError(err, "live room leave");
  }
}
