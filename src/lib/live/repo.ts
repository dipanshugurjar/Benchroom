import { getStore, randomId } from "../db";
import type { LiveMessage, LiveRoom } from "../types";

/** Room ids are the short shareable codes, so they are supplied by the caller. */

/**
 * Persistence for live 1v1 moots.
 *
 * A room and its transcript are ordinary documents in the same store used by
 * the rest of Benchroom, so they survive a restart and can be read back the
 * same way in either the JSON-file or Postgres adapter. Signalling is not here —
 * it is ephemeral and lives in `signaling.ts`.
 */

export async function createLiveRoom(
  room: Omit<LiveRoom, "createdAt" | "updatedAt">,
): Promise<LiveRoom> {
  const now = new Date().toISOString();
  const record: LiveRoom = { ...room, createdAt: now, updatedAt: now };
  return getStore().put<LiveRoom>("live_rooms", record);
}

export async function getLiveRoom(id: string): Promise<LiveRoom | null> {
  return getStore().get<LiveRoom>("live_rooms", id);
}

export async function updateLiveRoom(
  id: string,
  patch: Partial<LiveRoom>,
): Promise<LiveRoom | null> {
  const existing = await getLiveRoom(id);
  if (!existing) return null;
  const next: LiveRoom = {
    ...existing,
    ...patch,
    id: existing.id,
    updatedAt: new Date().toISOString(),
  };
  return getStore().put<LiveRoom>("live_rooms", next);
}

export async function listLiveRooms(): Promise<LiveRoom[]> {
  const all = await getStore().list<LiveRoom>("live_rooms");
  return all.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function listLiveMessages(roomId: string): Promise<LiveMessage[]> {
  const all = await getStore().list<LiveMessage>("live_messages");
  return all
    .filter((m) => m.roomId === roomId)
    .sort((a, b) => a.index - b.index);
}

export async function appendLiveMessage(
  message: Omit<LiveMessage, "id" | "index" | "createdAt">,
): Promise<LiveMessage> {
  const existing = await listLiveMessages(message.roomId);
  const record: LiveMessage = {
    ...message,
    id: randomId("lvm"),
    index: existing.length,
    createdAt: new Date().toISOString(),
  };
  return getStore().put<LiveMessage>("live_messages", record);
}

export async function deleteLiveRoom(id: string): Promise<void> {
  await getStore().removeWhere("live_messages", (d) => d.roomId === id);
  await getStore().remove("live_rooms", id);
}
