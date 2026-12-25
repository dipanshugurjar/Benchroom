import { z } from "zod";
import { checkPasswordStrength, hashPassword } from "@/lib/auth/password";
import { establishSession } from "@/lib/auth/session";
import { createUser, findUserByEmail, toPublicUser } from "@/lib/db/repo";
import { badRequest, ok, readJson, serverError } from "@/lib/api/http";
import { isEmail } from "@/lib/utils";

export const dynamic = "force-dynamic";

const schema = z.object({
  name: z.string().trim().min(1, "Enter your name.").max(80, "That name is too long."),
  email: z.string().trim().min(3, "Enter your email address."),
  password: z.string().min(1, "Choose a password."),
});

export async function POST(request: Request) {
  const parsed = await readJson(request, schema);
  if (!parsed.ok) return parsed.response;

  const { name, email, password } = parsed.data;

  if (!isEmail(email)) return badRequest("That does not look like a valid email address.");

  const strength = checkPasswordStrength(password);
  if (!strength.ok) {
    return badRequest(strength.problems.join(" "), { problems: strength.problems });
  }

  try {
    const existing = await findUserByEmail(email);
    if (existing) {
      return badRequest(
        "An account already exists for that email address. Sign in instead, or reset your password.",
      );
    }

    const user = await createUser({
      email,
      name,
      passwordHash: hashPassword(password),
      provider: "password",
    });

    await establishSession(user.id, request.headers.get("user-agent") ?? undefined);

    return ok({ user: toPublicUser(user) }, { status: 201 });
  } catch (err) {
    return serverError(err, "signup");
  }
}
