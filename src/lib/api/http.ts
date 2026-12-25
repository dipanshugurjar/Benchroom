import { NextResponse } from "next/server";
import { ZodError, type ZodType } from "zod";

/**
 * Small helpers for JSON API routes. Every error carries a message that is safe
 * to show the user — no stack traces, no internal detail, no provider secrets.
 */

export function ok<T>(data: T, init?: ResponseInit) {
  return NextResponse.json(data, init);
}

export function noContent() {
  return new NextResponse(null, { status: 204 });
}

export function fail(status: number, message: string, extra?: Record<string, unknown>) {
  return NextResponse.json({ error: message, ...extra }, { status });
}

export const badRequest = (message: string, extra?: Record<string, unknown>) =>
  fail(400, message, extra);
export const unauthorized = (message = "You need to be signed in to do that.") =>
  fail(401, message);
export const forbidden = (message = "You do not have access to that.") => fail(403, message);
export const notFound = (message = "Not found.") => fail(404, message);

export function serverError(err: unknown, context: string) {
  console.error(`[benchroom] ${context}`, err);
  return fail(500, "Something went wrong on our side. Please try again.");
}

/** Parses and validates a JSON body against a zod schema. */
export async function readJson<T>(
  request: Request,
  schema: ZodType<T>,
): Promise<{ ok: true; data: T } | { ok: false; response: NextResponse }> {
  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return { ok: false, response: badRequest("The request body was not valid JSON.") };
  }
  try {
    return { ok: true, data: schema.parse(raw) };
  } catch (err) {
    if (err instanceof ZodError) {
      const first = err.issues[0];
      return {
        ok: false,
        response: badRequest(
          first?.message ?? "The request was not valid.",
          { issues: err.issues.map((i) => ({ path: i.path.join("."), message: i.message })) },
        ),
      };
    }
    return { ok: false, response: badRequest("The request was not valid.") };
  }
}

/** Extracts the request origin, honouring reverse-proxy headers. */
export function requestOrigin(request: Request): string {
  const proto = request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim();
  const host =
    request.headers.get("x-forwarded-host")?.split(",")[0]?.trim() ??
    request.headers.get("host") ??
    "localhost:3000";
  return `${proto ?? "http"}://${host}`;
}
