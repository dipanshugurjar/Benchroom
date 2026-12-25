import crypto from "node:crypto";
import { getStore, randomId } from "./index";
import {
  DEFAULT_PREFERENCES,
  type AuthSessionRecord,
  type Bookmark,
  type MootSession,
  type PasswordResetRecord,
  type PublicUser,
  type Scorecard,
  type Turn,
  type User,
  type UserPreferences,
} from "../types";

export function toPublicUser(user: User): PublicUser {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    provider: user.provider,
    createdAt: user.createdAt,
    preferences: { ...DEFAULT_PREFERENCES, ...user.preferences },
  };
}

/* ------------------------------------------------------------------ */
/* Users                                                               */
/* ------------------------------------------------------------------ */

export async function findUserByEmail(email: string): Promise<User | null> {
  const normalised = email.trim().toLowerCase();
  const users = await getStore().list<User>("users");
  return users.find((u) => u.email === normalised) ?? null;
}

export async function findUserById(id: string): Promise<User | null> {
  return getStore().get<User>("users", id);
}

export async function findUserByGoogleId(googleId: string): Promise<User | null> {
  const users = await getStore().list<User>("users");
  return users.find((u) => u.googleId === googleId) ?? null;
}

export async function createUser(input: {
  email: string;
  name: string;
  passwordHash?: string;
  provider?: "password" | "google";
  googleId?: string;
}): Promise<User> {
  const now = new Date().toISOString();
  const user: User = {
    id: randomId("usr"),
    email: input.email.trim().toLowerCase(),
    name: input.name.trim() || input.email.split("@")[0],
    passwordHash: input.passwordHash,
    provider: input.provider ?? "password",
    googleId: input.googleId,
    createdAt: now,
    updatedAt: now,
    preferences: { ...DEFAULT_PREFERENCES },
  };
  return getStore().put<User>("users", user);
}

export async function updateUser(
  id: string,
  patch: Partial<Pick<User, "name" | "passwordHash" | "googleId" | "provider">> & {
    preferences?: Partial<UserPreferences>;
  },
): Promise<User | null> {
  const existing = await findUserById(id);
  if (!existing) return null;
  const next: User = {
    ...existing,
    ...patch,
    preferences: { ...existing.preferences, ...(patch.preferences ?? {}) },
    updatedAt: new Date().toISOString(),
  };
  return getStore().put<User>("users", next);
}

/* ------------------------------------------------------------------ */
/* Auth sessions                                                       */
/* ------------------------------------------------------------------ */

export async function createAuthSession(input: {
  userId: string;
  ttlDays: number;
  userAgent?: string;
}): Promise<AuthSessionRecord> {
  const now = new Date();
  const record: AuthSessionRecord = {
    id: randomId("ses"),
    userId: input.userId,
    createdAt: now.toISOString(),
    expiresAt: new Date(
      now.getTime() + input.ttlDays * 24 * 60 * 60 * 1000,
    ).toISOString(),
    userAgent: input.userAgent?.slice(0, 200),
  };
  return getStore().put<AuthSessionRecord>("auth_sessions", record);
}

export async function getAuthSession(id: string): Promise<AuthSessionRecord | null> {
  const record = await getStore().get<AuthSessionRecord>("auth_sessions", id);
  if (!record) return null;
  if (new Date(record.expiresAt).getTime() < Date.now()) {
    await getStore().remove("auth_sessions", id);
    return null;
  }
  return record;
}

export async function deleteAuthSession(id: string): Promise<void> {
  await getStore().remove("auth_sessions", id);
}

export async function deleteAuthSessionsForUser(userId: string): Promise<void> {
  await getStore().removeWhere("auth_sessions", (d) => d.userId === userId);
}

/* ------------------------------------------------------------------ */
/* Password resets                                                     */
/* ------------------------------------------------------------------ */

export function hashResetToken(token: string): string {
  return crypto.createHash("sha256").update(token).digest("hex");
}

export async function createPasswordReset(
  userId: string,
  ttlMinutes = 60,
): Promise<{ token: string; record: PasswordResetRecord }> {
  const token = crypto.randomBytes(32).toString("base64url");
  const now = new Date();
  const record: PasswordResetRecord = {
    id: randomId("rst"),
    userId,
    tokenHash: hashResetToken(token),
    createdAt: now.toISOString(),
    expiresAt: new Date(now.getTime() + ttlMinutes * 60 * 1000).toISOString(),
  };
  await getStore().put<PasswordResetRecord>("password_resets", record);
  return { token, record };
}

export async function getPasswordResetByToken(
  token: string,
): Promise<PasswordResetRecord | null> {
  const tokenHash = hashResetToken(token);
  const all = await getStore().list<PasswordResetRecord>("password_resets");
  const record = all.find((r) => r.tokenHash === tokenHash) ?? null;
  if (!record) return null;
  if (record.usedAt) return null;
  if (new Date(record.expiresAt).getTime() < Date.now()) return null;
  return record;
}

export async function markPasswordResetUsed(id: string): Promise<void> {
  const record = await getStore().get<PasswordResetRecord>("password_resets", id);
  if (!record) return;
  await getStore().put<PasswordResetRecord>("password_resets", {
    ...record,
    usedAt: new Date().toISOString(),
  });
}

export async function deletePasswordResetsForUser(userId: string): Promise<void> {
  await getStore().removeWhere("password_resets", (d) => d.userId === userId);
}

/* ------------------------------------------------------------------ */
/* Bookmarks                                                           */
/* ------------------------------------------------------------------ */

export async function listBookmarks(userId: string): Promise<Bookmark[]> {
  const all = await getStore().list<Bookmark>("bookmarks");
  return all
    .filter((b) => b.userId === userId)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function setBookmark(
  userId: string,
  caseSlug: string,
  bookmarked: boolean,
): Promise<{ bookmarked: boolean }> {
  const all = await getStore().list<Bookmark>("bookmarks");
  const existing = all.find((b) => b.userId === userId && b.caseSlug === caseSlug);

  if (!bookmarked) {
    if (existing) await getStore().remove("bookmarks", existing.id);
    return { bookmarked: false };
  }
  if (existing) return { bookmarked: true };

  const record: Bookmark = {
    id: randomId("bmk"),
    userId,
    caseSlug,
    createdAt: new Date().toISOString(),
  };
  await getStore().put<Bookmark>("bookmarks", record);
  return { bookmarked: true };
}

/* ------------------------------------------------------------------ */
/* Moot sessions                                                       */
/* ------------------------------------------------------------------ */

export async function createMootSession(
  session: Omit<MootSession, "id" | "createdAt" | "updatedAt">,
): Promise<MootSession> {
  const now = new Date().toISOString();
  const record: MootSession = {
    ...session,
    id: randomId("mts"),
    createdAt: now,
    updatedAt: now,
  };
  return getStore().put<MootSession>("moot_sessions", record);
}

export async function getMootSession(id: string): Promise<MootSession | null> {
  return getStore().get<MootSession>("moot_sessions", id);
}

export async function listMootSessions(userId: string): Promise<MootSession[]> {
  const all = await getStore().list<MootSession>("moot_sessions");
  return all
    .filter((s) => s.userId === userId)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function updateMootSession(
  id: string,
  patch: Partial<MootSession>,
): Promise<MootSession | null> {
  const existing = await getMootSession(id);
  if (!existing) return null;
  const next: MootSession = {
    ...existing,
    ...patch,
    id: existing.id,
    userId: existing.userId,
    updatedAt: new Date().toISOString(),
  };
  return getStore().put<MootSession>("moot_sessions", next);
}

export async function deleteMootSession(id: string): Promise<void> {
  await getStore().removeWhere("turns", (d) => d.sessionId === id);
  await getStore().removeWhere("scorecards", (d) => d.sessionId === id);
  await getStore().remove("moot_sessions", id);
}

export async function deleteAllMootSessions(userId: string): Promise<number> {
  const sessions = await listMootSessions(userId);
  for (const s of sessions) await deleteMootSession(s.id);
  return sessions.length;
}

/* ------------------------------------------------------------------ */
/* Turns                                                               */
/* ------------------------------------------------------------------ */

export async function appendTurn(
  turn: Omit<Turn, "id" | "createdAt">,
): Promise<Turn> {
  const record: Turn = {
    ...turn,
    id: randomId("trn"),
    createdAt: new Date().toISOString(),
  };
  return getStore().put<Turn>("turns", record);
}

export async function listTurns(sessionId: string): Promise<Turn[]> {
  const all = await getStore().list<Turn>("turns");
  return all
    .filter((t) => t.sessionId === sessionId)
    .sort((a, b) => a.index - b.index || a.createdAt.localeCompare(b.createdAt));
}

/* ------------------------------------------------------------------ */
/* Scorecards                                                          */
/* ------------------------------------------------------------------ */

export async function saveScorecard(
  scorecard: Omit<Scorecard, "id" | "createdAt">,
): Promise<Scorecard> {
  const record: Scorecard = {
    ...scorecard,
    id: randomId("scr"),
    createdAt: new Date().toISOString(),
  };
  const existing = await getScorecardBySession(scorecard.sessionId);
  if (existing) await getStore().remove("scorecards", existing.id);
  return getStore().put<Scorecard>("scorecards", record);
}

export async function getScorecardBySession(
  sessionId: string,
): Promise<Scorecard | null> {
  const all = await getStore().list<Scorecard>("scorecards");
  return all.find((s) => s.sessionId === sessionId) ?? null;
}

export async function listScorecards(userId: string): Promise<Scorecard[]> {
  const all = await getStore().list<Scorecard>("scorecards");
  return all
    .filter((s) => s.userId === userId)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

/* ------------------------------------------------------------------ */
/* Account deletion                                                    */
/* ------------------------------------------------------------------ */

/**
 * Erases every record Benchroom holds for a user. Sessions, turns, scorecards,
 * bookmarks, reset tokens and auth sessions all go.
 */
export async function eraseUser(userId: string): Promise<void> {
  const sessionIds = new Set((await listMootSessions(userId)).map((s) => s.id));
  await getStore().removeWhere("turns", (d) => sessionIds.has(d.sessionId as string));
  await getStore().removeWhere("scorecards", (d) => sessionIds.has(d.sessionId as string));
  await getStore().removeWhere("moot_sessions", (d) => d.userId === userId);
  await getStore().removeWhere("bookmarks", (d) => d.userId === userId);
  await getStore().removeWhere("password_resets", (d) => d.userId === userId);
  await getStore().removeWhere("auth_sessions", (d) => d.userId === userId);
  await getStore().remove("users", userId);
}

/** Deletes all practice history but keeps the account itself. */
export async function erasePracticeHistory(userId: string): Promise<void> {
  const sessionIds = new Set((await listMootSessions(userId)).map((s) => s.id));
  await getStore().removeWhere("turns", (d) => sessionIds.has(d.sessionId as string));
  await getStore().removeWhere("scorecards", (d) => sessionIds.has(d.sessionId as string));
  await getStore().removeWhere("moot_sessions", (d) => d.userId === userId);
}

export async function exportUserData(userId: string) {
  const user = await findUserById(userId);
  const sessions = await listMootSessions(userId);
  const sessionIds = new Set(sessions.map((s) => s.id));
  const allTurns = await getStore().list<Turn>("turns");
  const turns = allTurns
    .filter((t) => sessionIds.has(t.sessionId))
    .sort((a, b) => a.index - b.index);
  const scorecards = await listScorecards(userId);
  const bookmarks = await listBookmarks(userId);

  return {
    exportedAt: new Date().toISOString(),
    notice:
      "This export contains everything Benchroom stores for your account. Microphone audio and camera video are never stored.",
    account: user ? toPublicUser(user) : null,
    sessions,
    turns,
    scorecards,
    bookmarks,
  };
}
