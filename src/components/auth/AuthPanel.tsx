import type { ReactNode } from "react";
import Link from "next/link";
import { Logo } from "@/components/brand/Logo";
import { Card } from "@/components/ui/primitives";
import { Reveal } from "@/components/ui/Reveal";

/** Shared, centred shell for the sign-in, sign-up and reset screens. */
export function AuthPanel({
  title,
  description,
  children,
  footer,
}: {
  title: string;
  description: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <div className="mx-auto flex w-full max-w-md flex-col gap-6 px-4 py-14 sm:py-20">
      <Reveal variant="up" className="flex flex-col items-center gap-5 text-center">
        <Link href="/" aria-label="Benchroom home">
          <Logo showTagline />
        </Link>
        <div className="flex flex-col gap-2">
          <h1 className="text-[1.6rem] font-semibold leading-tight tracking-[-0.03em] text-primary">
            {title}
          </h1>
          <p className="text-pretty text-[0.9rem] leading-relaxed text-secondary">{description}</p>
        </div>
      </Reveal>

      <Reveal variant="up" delay={90}>
        <Card strong className="flex flex-col gap-5">
          {children}
        </Card>
      </Reveal>

      {footer ? (
        <Reveal variant="up" delay={160} className="text-center text-[0.85rem] text-secondary">
          {footer}
        </Reveal>
      ) : null}
    </div>
  );
}

/** Google's mark, drawn inline so no third-party script or font is loaded. */
export function GoogleMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <path
        fill="#4285F4"
        d="M21.6 12.23c0-.7-.06-1.37-.18-2.02H12v3.82h5.38a4.6 4.6 0 0 1-2 3.02v2.5h3.24c1.9-1.75 2.98-4.32 2.98-7.32Z"
      />
      <path
        fill="#34A853"
        d="M12 22c2.7 0 4.96-.9 6.62-2.43l-3.24-2.5c-.9.6-2.05.96-3.38.96-2.6 0-4.8-1.76-5.58-4.12H3.06v2.59A10 10 0 0 0 12 22Z"
      />
      <path
        fill="#FBBC05"
        d="M6.42 13.9a6 6 0 0 1 0-3.8V7.5H3.06a10 10 0 0 0 0 9l3.36-2.6Z"
      />
      <path
        fill="#EA4335"
        d="M12 5.98c1.47 0 2.79.5 3.83 1.5l2.87-2.87C16.96 2.99 14.7 2 12 2A10 10 0 0 0 3.06 7.5l3.36 2.6C7.2 7.74 9.4 5.98 12 5.98Z"
      />
    </svg>
  );
}
