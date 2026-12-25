import type { SVGProps } from "react";

/**
 * The Benchroom mark: a speech mark enclosing a bench. Monochrome, drawn in
 * currentColor so it inherits the surrounding text colour, and legible at the
 * small sizes used in the navigation bar.
 */
export function LogoMark({ className, ...props }: SVGProps<SVGSVGElement>) {
  return (
    <svg
      viewBox="0 0 32 32"
      fill="none"
      aria-hidden="true"
      className={className}
      {...props}
    >
      <rect
        x="3.1"
        y="3.1"
        width="25.8"
        height="19.4"
        rx="6.2"
        stroke="currentColor"
        strokeWidth="2"
      />
      <path d="M9.6 22.4V29.2L16.6 22.4H9.6Z" fill="currentColor" />
      <path
        d="M8.7 13.9h14.6"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
      />
      <path
        d="M11.6 13.9v3.9M20.4 13.9v3.9"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function Logo({
  className,
  showTagline = false,
  compact = false,
}: {
  className?: string;
  showTagline?: boolean;
  compact?: boolean;
}) {
  return (
    <span className={["inline-flex items-center gap-2.5", className].filter(Boolean).join(" ")}>
      <LogoMark className={compact ? "size-6" : "size-7"} />
      <span className="flex flex-col leading-none">
        <span className="text-[0.95rem] font-semibold tracking-[-0.02em] text-primary">
          Benchroom
        </span>
        {showTagline ? (
          <span className="mt-1 text-[0.66rem] font-medium uppercase tracking-[0.16em] text-tertiary">
            Practice the art of argument
          </span>
        ) : null}
      </span>
    </span>
  );
}
