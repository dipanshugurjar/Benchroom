import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentPublicUser } from "@/lib/auth/session";
import { isGoogleConfigured } from "@/lib/auth/google";
import { safeInternalPath } from "@/lib/utils";
import { AuthPanel } from "@/components/auth/AuthPanel";
import { SignInForm } from "@/components/auth/SignInForm";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Sign in",
  description: "Sign in to Benchroom to keep your practice history, transcripts and scorecards.",
};

const ERROR_MESSAGES: Record<string, string> = {
  "google-unconfigured":
    "Google sign-in is not configured on this deployment. Sign in with your email address instead.",
  "google-denied": "Google sign-in was cancelled before it completed.",
  "google-invalid": "The Google sign-in response was incomplete. Please try again.",
  "google-state": "The Google sign-in request expired. Please try again.",
  "google-failed": "Google sign-in could not be completed. Please try again or use your email.",
};

export default async function SignInPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; error?: string }>;
}) {
  const { next: rawNext, error } = await searchParams;
  const next = safeInternalPath(rawNext, "/dashboard");

  const user = await getCurrentPublicUser();
  if (user) redirect(next);

  return (
    <AuthPanel
      title="Sign in to Benchroom"
      description="Your sessions, transcripts and scorecards stay with your account."
      footer={
        <>
          New to Benchroom?{" "}
          <Link
            href={`/signup${rawNext ? `?next=${encodeURIComponent(next)}` : ""}`}
            className="font-medium text-primary underline decoration-[var(--hairline-strong)] underline-offset-4"
          >
            Create an account
          </Link>
        </>
      }
    >
      <SignInForm
        next={next}
        googleConfigured={isGoogleConfigured()}
        initialError={error ? ERROR_MESSAGES[error] ?? "Sign in could not be completed." : null}
      />
    </AuthPanel>
  );
}
