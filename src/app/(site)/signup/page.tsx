import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentPublicUser } from "@/lib/auth/session";
import { isGoogleConfigured } from "@/lib/auth/google";
import { safeInternalPath } from "@/lib/utils";
import { AuthPanel } from "@/components/auth/AuthPanel";
import { SignUpForm } from "@/components/auth/SignUpForm";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Create an account",
  description:
    "Create a Benchroom account to keep your transcripts, scorecards, bookmarks and performance history.",
};

export default async function SignUpPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const { next: rawNext } = await searchParams;
  const next = safeInternalPath(rawNext, "/dashboard");

  const user = await getCurrentPublicUser();
  if (user) redirect(next);

  return (
    <AuthPanel
      title="Create your account"
      description="An account keeps your practice history, transcripts and scorecards in one place. You can practise as a guest without one."
      footer={
        <>
          Already have an account?{" "}
          <Link
            href={`/signin${rawNext ? `?next=${encodeURIComponent(next)}` : ""}`}
            className="font-medium text-primary underline decoration-[var(--hairline-strong)] underline-offset-4"
          >
            Sign in
          </Link>
        </>
      }
    >
      <SignUpForm next={next} googleConfigured={isGoogleConfigured()} />
    </AuthPanel>
  );
}
