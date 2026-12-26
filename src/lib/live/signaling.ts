import type { LiveSignal } from "../types";

/**
 * Live signalling and presence hub.
 *
 * WebRTC needs a place for two browsers to exchange offers, answers and ICE
 * candidates. Benchroom keeps that exchange in process memory and relays it
 * through short polling, which means a live moot needs no extra service and no
 * third-party account. Signalling messages are deliberately ephemeral: they are
 * pruned after {@link SIGNAL_TTL_MS} and never written to storage.
 *
 * This assumes a single Node process — the same assumption the rest of the app
 * already makes (see the singleton store in `db/index.ts`). Everything lives on
 * `globalThis` so it survives a development hot reload.
 */

/** A participant is shown as online for this long after their last poll. */
export const ONLINE_WINDOW_MS = 7000;
/** Signalling messages older than this are dropped. */
const SIGNAL_TTL_MS = 90_000;

interface Hub {
  seq: number;
  signals: Map<string, LiveSignal[]>;
  presence: Map<string, Map<string, number>>;
}

const globalRef = globalThis as unknown as { __benchroomLiveHub?: Hub };

function hub(): Hub {
  if (!globalRef.__benchroomLiveHub) {
    globalRef.__benchroomLiveHub = {
      seq: 0,
      signals: new Map(),
      presence: new Map(),
    };
  }
  return globalRef.__benchroomLiveHub;
}

function prune(list: LiveSignal[]): LiveSignal[] {
  const cutoff = Date.now() - SIGNAL_TTL_MS;
  return list.filter((s) => new Date(s.createdAt).getTime() >= cutoff);
}

export function pushSignal(input: {
  roomId: string;
  fromId: string;
  toId?: string | null;
  kind: LiveSignal["kind"];
  payload: unknown;
}): LiveSignal {
  const h = hub();
  h.seq += 1;
  const signal: LiveSignal = {
    seq: h.seq,
    roomId: input.roomId,
    fromId: input.fromId,
    toId: input.toId ?? null,
    kind: input.kind,
    payload: input.payload ?? null,
    createdAt: new Date().toISOString(),
  };
  const list = prune([...(h.signals.get(input.roomId) ?? []), signal]);
  h.signals.set(input.roomId, list);
  return signal;
}

/**
 * Signals addressed to a viewer (or broadcast) after a cursor. A peer never
 * receives its own signals back.
 */
export function signalsSince(roomId: string, viewerId: string, afterSeq: number): LiveSignal[] {
  const list = prune(hub().signals.get(roomId) ?? []);
  return list.filter(
    (s) => s.seq > afterSeq && s.fromId !== viewerId && (s.toId === null || s.toId === viewerId),
  );
}

export function touchPresence(roomId: string, participantId: string): void {
  const h = hub();
  const rooms = h.presence.get(roomId) ?? new Map<string, number>();
  rooms.set(participantId, Date.now());
  h.presence.set(roomId, rooms);
}

/** Drop a participant from presence immediately, e.g. when they leave. */
export function removePresence(roomId: string, participantId: string): void {
  hub().presence.get(roomId)?.delete(participantId);
}

export function isOnline(roomId: string, participantId: string): boolean {
  const seen = hub().presence.get(roomId)?.get(participantId);
  return typeof seen === "number" && Date.now() - seen < ONLINE_WINDOW_MS;
}

export function clearRoom(roomId: string): void {
  const h = hub();
  h.signals.delete(roomId);
  h.presence.delete(roomId);
}
