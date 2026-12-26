import crypto from "node:crypto";
import { DEMO_ENGINE_DISCLOSURE } from "../ai/demo-engine";
import { judgeInterject, judgeOpening, LIVE_JUDGE_ID as JUDGE_ID, type JudgeTurn } from "../ai/live-judge";
import { describeProvider } from "../ai/provider";
import { randomId } from "../db";
import {
  LIVE_SIDES,
  LIVE_SIDE_LABELS,
  type LiveMessage,
  type LiveMessageKind,
  type LiveParticipant,
  type LiveRoom,
  type LiveRoomVisibility,
  type LiveSeat,
  type LiveSide,
  type LiveSignal,
  type LiveTopic,
  type PublicLiveRoom,
} from "../types";
import {
  ONLINE_WINDOW_MS,
  isOnline,
  pushSignal,
  removePresence,
  signalsSince,
  touchPresence,
} from "./signaling";
import {
  appendLiveMessage,
  createLiveRoom,
  getLiveRoom,
  listLiveMessages,
  listLiveRooms,
  updateLiveRoom,
} from "./repo";

/**
 * Live moot service.
 *
 * Owns the lifecycle of a two-seat room: creating it, seating the two counsel,
 * relaying their submissions to each other and to the bench, and closing it
 * with the judge's ruling. Every read returns a {@link PublicLiveRoom} so a
 * participant's seat secret can never leak to the other side.
 */

const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

function generateRoomCode(length = 6): string {
  const bytes = crypto.randomBytes(length);
  let out = "";
  for (let i = 0; i < length; i += 1) {
    out += CODE_ALPHABET[bytes[i] % CODE_ALPHABET.length];
  }
  return out;
}

async function uniqueRoomCode(): Promise<string> {
  for (let attempt = 0; attempt < 6; attempt += 1) {
    const code = generateRoomCode();
    if (!(await getLiveRoom(code))) return code;
  }
  return generateRoomCode(8);
}

function isRecentlyJoined(participant: LiveParticipant): boolean {
  return Date.now() - new Date(participant.joinedAt).getTime() < ONLINE_WINDOW_MS;
}

export function toPublicRoom(room: LiveRoom): PublicLiveRoom {
  const taken = new Set(room.participants.map((p) => p.side));
  return {
    id: room.id,
    topic: room.topic,
    status: room.status,
    visibility: room.visibility,
    hostId: room.hostId,
    participants: room.participants.map((p) => ({
      id: p.id,
      name: p.name,
      side: p.side,
      isHost: p.isHost,
      micOn: p.micOn,
      cameraOn: p.cameraOn,
      online: isOnline(room.id, p.id) || isRecentlyJoined(p),
    })),
    openSeats: LIVE_SIDES.filter((s) => !taken.has(s)),
    engine: room.engine,
    createdAt: room.createdAt,
    updatedAt: room.updatedAt,
    endedAt: room.endedAt,
    ruling: room.ruling,
  };
}

type Post = Omit<LiveMessage, "id" | "index" | "createdAt" | "roomId">;

async function post(roomId: string, message: Post): Promise<LiveMessage> {
  return appendLiveMessage({ ...message, roomId });
}

function systemMessage(text: string): Post {
  return {
    authorId: "system",
    authorLabel: "Courtroom",
    role: "system",
    kind: "system",
    text,
  };
}

function judgeMessage(text: string): Post {
  return {
    authorId: JUDGE_ID,
    authorLabel: "The Bench",
    role: "assistant",
    kind: "judge",
    text,
  };
}

/* ------------------------------------------------------------------ */
/* Lifecycle                                                           */
/* ------------------------------------------------------------------ */

export async function createRoom(input: {
  name: string;
  side: LiveSide;
  topic: LiveTopic;
  visibility?: LiveRoomVisibility;
}): Promise<{ room: LiveRoom; seat: LiveSeat }> {
  const provider = describeProvider();
  const id = await uniqueRoomCode();
  const now = new Date().toISOString();
  const host: LiveParticipant = {
    id: randomId("lp"),
    secret: randomId("lps"),
    name: input.name.trim().slice(0, 60) || "Counsel",
    side: input.side,
    isHost: true,
    joinedAt: now,
    lastSeen: now,
    micOn: true,
    cameraOn: true,
  };

  const room = await createLiveRoom({
    id,
    topic: input.topic,
    status: "waiting",
    visibility: input.visibility ?? "public",
    hostId: host.id,
    participants: [host],
    coveredIssueIds: [],
    engine: provider.engine,
  });

  touchPresence(room.id, host.id);
  return { room, seat: { participantId: host.id, secret: host.secret } };
}

export function authenticate(
  room: LiveRoom,
  participantId: string | null | undefined,
  secret: string | null | undefined,
): LiveParticipant | null {
  if (!participantId || !secret) return null;
  return room.participants.find((p) => p.id === participantId && p.secret === secret) ?? null;
}

export async function listOpenRooms(): Promise<PublicLiveRoom[]> {
  const rooms = await listLiveRooms();
  return rooms
    .filter((r) => r.visibility === "public" && r.status !== "ended" && r.participants.length < 2)
    // A room still waiting for its second counsel only shows while the host is
    // actually present, so abandoned rooms never linger in the lobby.
    .filter(
      (r) =>
        r.status !== "waiting" ||
        r.participants.some((p) => isOnline(r.id, p.id) || isRecentlyJoined(p)),
    )
    .map(toPublicRoom);
}

export interface JoinInput {
  name: string;
  side: LiveSide;
}

export async function joinRoom(
  roomId: string,
  input: JoinInput,
): Promise<{ ok: true; room: LiveRoom; seat: LiveSeat } | { ok: false; status: number; error: string }> {
  const room = await getLiveRoom(roomId);
  if (!room) return { ok: false, status: 404, error: "That moot room does not exist." };
  if (room.status === "ended") return { ok: false, status: 409, error: "That moot has already ended." };
  if (room.participants.length >= 2) {
    return { ok: false, status: 409, error: "Both seats in that moot are already taken." };
  }
  if (room.participants.some((p) => p.side === input.side)) {
    return { ok: false, status: 409, error: `The ${LIVE_SIDE_LABELS[input.side]} seat is already taken.` };
  }

  const now = new Date().toISOString();
  const participant: LiveParticipant = {
    id: randomId("lp"),
    secret: randomId("lps"),
    name: input.name.trim().slice(0, 60) || "Counsel",
    side: input.side,
    isHost: false,
    joinedAt: now,
    lastSeen: now,
    micOn: true,
    cameraOn: true,
  };

  const participants = [...room.participants, participant];
  const becomesLive = participants.length === 2 && room.status === "waiting";

  let updated = await updateLiveRoom(roomId, {
    participants,
    status: becomesLive ? "live" : room.status,
  });
  if (!updated) return { ok: false, status: 500, error: "The moot could not be updated." };

  touchPresence(roomId, participant.id);

  await post(roomId, systemMessage(`${participant.name} joined for the ${LIVE_SIDE_LABELS[input.side]}.`));

  if (becomesLive) {
    const opening = await judgeOpening(room.topic);
    await post(roomId, judgeMessage(opening.say));
    if (opening.engine === "demo") {
      await post(roomId, systemMessage(`Demo mode. ${DEMO_ENGINE_DISCLOSURE}`));
    }
    updated = (await updateLiveRoom(roomId, { engine: opening.engine })) ?? updated;
  }

  return { ok: true, room: updated, seat: { participantId: participant.id, secret: participant.secret } };
}

export async function leaveRoom(roomId: string, participantId: string): Promise<LiveRoom | null> {
  const room = await getLiveRoom(roomId);
  if (!room) return null;
  const leaving = room.participants.find((p) => p.id === participantId);
  if (!leaving) return room;

  const participants = room.participants.filter((p) => p.id !== participantId);
  const updated = await updateLiveRoom(roomId, {
    participants,
    status: room.status === "ended" ? "ended" : "waiting",
  });

  removePresence(roomId, participantId);
  await post(roomId, systemMessage(`${leaving.name} left the courtroom.`));
  return updated;
}

export async function endRoom(
  roomId: string,
  participantId: string,
  ruling: { say: string; engine: "live" | "demo" } | null,
): Promise<LiveRoom | null> {
  const room = await getLiveRoom(roomId);
  if (!room) return null;
  const actor = room.participants.find((p) => p.id === participantId);
  if (!actor) return null;

  if (ruling?.say) {
    await post(roomId, judgeMessage(ruling.say));
  }

  const now = new Date().toISOString();
  return updateLiveRoom(roomId, {
    status: "ended",
    endedAt: now,
    ruling: ruling?.say,
    engine: ruling?.engine ?? room.engine,
  });
}

/* ------------------------------------------------------------------ */
/* Turn-taking                                                         */
/* ------------------------------------------------------------------ */

export async function postChat(
  roomId: string,
  participant: LiveParticipant,
  text: string,
  kind: LiveMessageKind = "submission",
): Promise<LiveMessage> {
  return post(roomId, {
    authorId: participant.id,
    authorLabel: participant.name,
    side: participant.side,
    role: "user",
    kind,
    text,
  });
}

function transcriptFrom(messages: LiveMessage[]): JudgeTurn[] {
  return messages
    .filter((m) => m.kind === "submission" || m.kind === "judge")
    .map((m) => ({
      side: m.side,
      speaker:
        m.authorId === JUDGE_ID
          ? "The Bench"
          : m.side
            ? LIVE_SIDE_LABELS[m.side]
            : m.authorLabel,
      text: m.text,
    }));
}

/** Invite the bench to press a point in the light of everything said so far. */
export async function askBench(
  roomId: string,
  participant: LiveParticipant,
): Promise<{ message: LiveMessage; engine: "live" | "demo" } | null> {
  const room = await getLiveRoom(roomId);
  if (!room) return null;
  const messages = await listLiveMessages(roomId);
  const result = await judgeInterject(room.topic, transcriptFrom(messages), participant.side);
  const message = await post(roomId, judgeMessage(result.say));
  return { message, engine: result.engine };
}

export async function buildRuling(roomId: string): Promise<{ say: string; engine: "live" | "demo" } | null> {
  const room = await getLiveRoom(roomId);
  if (!room) return null;
  const messages = await listLiveMessages(roomId);
  const { judgeRuling } = await import("../ai/live-judge");
  const result = await judgeRuling(room.topic, transcriptFrom(messages));
  return { say: result.say, engine: result.engine };
}

/* ------------------------------------------------------------------ */
/* Polling                                                             */
/* ------------------------------------------------------------------ */

export interface PollResult {
  room: PublicLiveRoom;
  messages: LiveMessage[];
  messageCursor: number;
  signals: LiveSignal[];
  viewerId: string;
}

export async function pollRoom(
  roomId: string,
  participantId: string,
  afterSeq = 0,
): Promise<PollResult | null> {
  const room = await getLiveRoom(roomId);
  if (!room) return null;
  touchPresence(roomId, participantId);
  const messages = await listLiveMessages(roomId);
  return {
    room: toPublicRoom(room),
    messages,
    messageCursor: messages.length,
    signals: signalsSince(roomId, participantId, afterSeq),
    viewerId: participantId,
  };
}

export async function patchSelf(
  roomId: string,
  participantId: string,
  patch: { micOn?: boolean; cameraOn?: boolean },
): Promise<LiveRoom | null> {
  const room = await getLiveRoom(roomId);
  if (!room) return null;
  const participants = room.participants.map((p) =>
    p.id === participantId
      ? { ...p, ...(patch.micOn !== undefined ? { micOn: patch.micOn } : {}), ...(patch.cameraOn !== undefined ? { cameraOn: patch.cameraOn } : {}) }
      : p,
  );
  return updateLiveRoom(roomId, { participants });
}

export function relaySignal(
  roomId: string,
  fromId: string,
  toId: string | null,
  kind: "offer" | "answer" | "ice" | "bye",
  payload: unknown,
): void {
  pushSignal({ roomId, fromId, toId, kind, payload });
  touchPresence(roomId, fromId);
}
