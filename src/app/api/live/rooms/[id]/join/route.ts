import { fail, ok, readJson, serverError } from "@/lib/api/http";
import { liveJoinSchema } from "@/lib/api/schemas";
import { joinRoom, toPublicRoom } from "@/lib/live/service";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

/** Take the free seat in an existing room. */
export async function POST(request: Request, ctx: Ctx) {
  const { id } = await ctx.params;
  const parsed = await readJson(request, liveJoinSchema);
  if (!parsed.ok) return parsed.response;

  try {
    const result = await joinRoom(id, parsed.data);
    if (!result.ok) return fail(result.status, result.error);
    return ok({ room: toPublicRoom(result.room), seat: result.seat });
  } catch (err) {
    return serverError(err, "live room join");
  }
}
