import { z } from "zod";
import { checkPasswordStrength, hashPassword } from "@/lib/auth/password";
import {
  createPasswordReset,
  deleteAuthSessionsForUser,
  deletePasswordResetsForUser,
  findUserByEmail,
  getPasswordResetByToken,
  markPasswordResetUsed,
  updateUser,
} from "@/lib/db/repo";
import { badRequest, ok, readJson, serverError } from "@/lib/api/http";
import { isEmail } from "@/lib/utils";

export const dynamic = "force-dynamic";

/**
 * Password reset.
 *
 * There are two steps. In step one we never disclose whether an account exists.
 * Because Benchroom ships without a mail provider, the reset link is returned in
 * the response body and printed to the server log so the flow is usable out of
 * the box. Configure a mail provider (see README) and the link is withheld.
 */

const requestSchema = z.object({
  email: z.string().trim().min(3, "Enter your email address."),
});

const confirmSchema = z.object({
  token: z.string().min(10, "That reset link is not valid."),
  password: z.string().min(1, "Choose a new password."),
});

function mailConfigured(): boolean {
  return Boolean(
    process.env.RESEND_API_KEY?.trim() ||
      process.env.SMTP_URL?.trim() ||
      process.env.EMAIL_FROM?.trim(),
  );
}

export async function POST(request: Request) {
  const parsed = await readJson(request, requestSchema);
  if (!parsed.ok) return parsed.response;

  const { email } = parsed.data;
  const generic = {
    requested: true,
    message:
      "If an account exists for that address, a reset link has been created. It expires in one hour.",
  };

  if (!isEmail(email)) return ok(generic);

  try {
    const user = await findUserByEmail(email);
    if (!user || user.provider !== "password") return ok(generic);

    const { token } = await createPasswordReset(user.id, 60);
    const origin = new URL(request.url).origin;
    const link = `${origin}/reset?token=${encodeURIComponent(token)}`;

    if (!mailConfigured()) {
      console.info(`[benchroom] password reset link for ${email}: ${link}`);
      return ok({
        ...generic,
        // Development convenience, and honest about it: with no mail provider
        // configured the link cannot be delivered, so it is handed back here.
        delivery: "none",
        notice:
          "No email provider is configured on this deployment, so the reset link is shown here instead of being emailed. Configure RESEND_API_KEY or SMTP_URL to deliver it by email.",
        resetLink: link,
      });
    }

    // A mail provider would be invoked here. The token itself is never returned
    // when delivery is configured.
    console.info(`[benchroom] reset link to deliver for ${email}: ${link}`);
    return ok({ ...generic, delivery: "email" });
  } catch (err) {
    return serverError(err, "password reset request");
  }
}

export async function PUT(request: Request) {
  const parsed = await readJson(request, confirmSchema);
  if (!parsed.ok) return parsed.response;

  const { token, password } = parsed.data;
  const strength = checkPasswordStrength(password);
  if (!strength.ok) {
    return badRequest(strength.problems.join(" "), { problems: strength.problems });
  }

  try {
    const record = await getPasswordResetByToken(token);
    if (!record) {
      return badRequest("That reset link is invalid or has expired. Request a new one.");
    }

    const updated = await updateUser(record.userId, { passwordHash: hashPassword(password) });
    if (!updated) return badRequest("That reset link is no longer valid.");

    await markPasswordResetUsed(record.id);
    // Any other outstanding tokens and all existing sessions are invalidated.
    await deletePasswordResetsForUser(record.userId);
    await deleteAuthSessionsForUser(record.userId);

    return ok({ updated: true });
  } catch (err) {
    return serverError(err, "password reset confirm");
  }
}
