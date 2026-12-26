import { forbidden, notFound, ok, readJson, serverError } from "@/lib/api/http";
import { liveMessageSchema } from "@/lib/api/schemas";
import { getLiveRoom } from "@/lib/live/repo";
import { authenticate, postChat } from "@/lib/live/service";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

/** File a submission or a chat note. Submissions also reach the bench. */
export async function POST(request: Request, ctx: Ctx) {
  const { id } = await ctx.params;
  const parsed = await readJson(request, liveMessageSchema);
  if (!parsed.ok) return parsed.response;

  try {
    const room = await getLiveRoom(id);
    if (!room) return notFound("That moot room does not exist.");
    const me = authenticate(room, parsed.data.participantId, parsed.data.secret);
    if (!me) return forbidden("That seat is not yours.");

    const message = await postChat(id, me, parsed.data.text, parsed.data.kind ?? "submission");
    return ok({ message }, { status: 201 });
  } catch (err) {
    return serverError(err, "live message post");
  }
}
