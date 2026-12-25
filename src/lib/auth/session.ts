import { cookies } from "next/headers";
import {
  createAuthSession,
  deleteAuthSession,
  findUserById,
  getAuthSession,
  toPublicUser,
} from "../db/repo";
import type { PublicUser, User } from "../types";

/**
 * Opaque-token sessions.
 *
 * The cookie holds only a random identifier; the session record lives on the
 * server, so a stolen cookie can be revoked and no user data is readable from
 * the token. The cookie is HttpOnly, SameSite=Lax and Secure in production.
 */

export const SESSION_COOKIE = "benchroom_session";
const TTL_DAYS = 30;

export async function establishSession(userId: string, userAgent?: string) {
  const record = await createAuthSession({ userId, ttlDays: TTL_DAYS, userAgent });
  const jar = await cookies();
  jar.set(SESSION_COOKIE, record.id, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: TTL_DAYS * 24 * 60 * 60,
  });
  return record;
}

export async function destroySession() {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (token) await deleteAuthSession(token);
  jar.set(SESSION_COOKIE, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0,
  });
}

export async function getCurrentUser(): Promise<User | null> {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (!token) return null;

  const session = await getAuthSession(token);
  if (!session) return null;

  const user = await findUserById(session.userId);
  if (!user) return null;
  return user;
}

export async function getCurrentPublicUser(): Promise<PublicUser | null> {
  const user = await getCurrentUser();
  return user ? toPublicUser(user) : null;
}
