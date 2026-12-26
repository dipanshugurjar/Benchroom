import { describeProvider } from "@/lib/ai/provider";
import { badRequest, ok, readJson, serverError } from "@/lib/api/http";
import { liveCreateSchema } from "@/lib/api/schemas";
import { getCase } from "@/lib/cases";
import { createRoom, listOpenRooms, toPublicRoom } from "@/lib/live/service";

export const dynamic = "force-dynamic";

/** The public lobby: every open seat anyone can walk into. */
export async function GET() {
  try {
    const [rooms] = await Promise.all([listOpenRooms()]);
    return ok({ rooms, engine: describeProvider().engine });
  } catch (err) {
    return serverError(err, "live lobby list");
  }
}

/** Open a room and take one of the two seats. */
export async function POST(request: Request) {
  const parsed = await readJson(request, liveCreateSchema);
  if (!parsed.ok) return parsed.response;

  const body = parsed.data;
  if (body.topic.kind === "case") {
    const mootCase = getCase(body.topic.caseSlug ?? "");
    if (!mootCase) return badRequest("That case is not in the Benchroom library.");
  }

  try {
    const { room, seat } = await createRoom({
      name: body.name,
      side: body.side,
      topic: body.topic,
      visibility: body.visibility,
    });
    return ok({ room: toPublicRoom(room), seat }, { status: 201 });
  } catch (err) {
    return serverError(err, "live room create");
  }
}
