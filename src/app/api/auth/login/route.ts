import { z } from "zod";
import { verifyPassword } from "@/lib/auth/password";
import { establishSession } from "@/lib/auth/session";
import { findUserByEmail, toPublicUser } from "@/lib/db/repo";
import { fail, ok, readJson, serverError } from "@/lib/api/http";
import { isEmail } from "@/lib/utils";

export const dynamic = "force-dynamic";

const schema = z.object({
  email: z.string().trim().min(3, "Enter your email address."),
  password: z.string().min(1, "Enter your password."),
});

export async function POST(request: Request) {
  const parsed = await readJson(request, schema);
  if (!parsed.ok) return parsed.response;

  const { email, password } = parsed.data;
  if (!isEmail(email)) return fail(401, "Those credentials were not recognised.");

  try {
    const user = await findUserByEmail(email);
    // One message for both cases: never reveal whether an account exists.
    if (!user || user.provider !== "password" || !verifyPassword(password, user.passwordHash)) {
      return fail(401, "Those credentials were not recognised.");
    }

    await establishSession(user.id, request.headers.get("user-agent") ?? undefined);
    return ok({ user: toPublicUser(user) });
  } catch (err) {
    return serverError(err, "login");
  }
}
