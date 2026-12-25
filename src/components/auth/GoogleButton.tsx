import { buttonClass } from "@/components/ui/primitives";
import { GoogleMark } from "@/components/auth/AuthPanel";

/**
 * Google sign-in is optional. When the deployment has no Google credentials the
 * route redirects back with an error rather than pretending the provider exists,
 * so the caller tells the user plainly.
 */
export function GoogleButton({ next, configured }: { next: string; configured: boolean }) {
  if (!configured) return null;
  return (
    <a
      href={`/api/auth/google?next=${encodeURIComponent(next)}`}
      className={buttonClass({ variant: "secondary", size: "md", className: "w-full" })}
    >
      <GoogleMark className="size-[18px]" />
      Continue with Google
    </a>
  );
}
