import type { Metadata } from "next";
import Link from "next/link";
import { AuthPanel } from "@/components/auth/AuthPanel";
import { ResetFlow } from "@/components/auth/ResetFlow";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Reset your password",
  description: "Request a Benchroom password reset link, or set a new password with a reset token.",
};

export default async function ResetPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string }>;
}) {
  const { token } = await searchParams;
  const hasToken = Boolean(token && token.length > 10);

  return (
    <AuthPanel
      title={hasToken ? "Set a new password" : "Reset your password"}
      description={
        hasToken
          ? "Choose a new password for your account. Signing in elsewhere will require the new one."
          : "Enter the email address on your account and we will create a reset link. For your security, we never reveal whether an address is registered."
      }
      footer={
        <Link
          href="/signin"
          className="font-medium text-primary underline decoration-[var(--hairline-strong)] underline-offset-4"
        >
          Back to sign in
        </Link>
      }
    >
      <ResetFlow token={hasToken ? token! : null} />
    </AuthPanel>
  );
}
