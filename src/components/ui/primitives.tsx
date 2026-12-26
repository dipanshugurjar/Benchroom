import type {
  ButtonHTMLAttributes,
  HTMLAttributes,
  ReactNode,
} from "react";
import Link from "next/link";
import { cn } from "@/lib/utils";

/* ------------------------------------------------------------------ */
/* Buttons                                                             */
/* ------------------------------------------------------------------ */

export type ButtonVariant = "primary" | "secondary" | "ghost" | "quiet" | "danger";
export type ButtonSize = "sm" | "md" | "lg" | "icon";

const VARIANTS: Record<ButtonVariant, string> = {
  primary:
    "bg-primary text-inverse border border-transparent shadow-[var(--shadow-ambient),inset_0_1px_0_rgba(255,255,255,0.18)] hover:-translate-y-px hover:opacity-90 active:translate-y-0 active:opacity-100",
  secondary:
    "glass text-primary hover:bg-[var(--surface-glass-strong)]",
  ghost:
    "bg-transparent text-secondary hover:text-primary hover:bg-[var(--surface-sunken)] border border-transparent",
  quiet:
    "bg-[var(--surface-sunken)] text-primary border border-hairline hover:border-hairline-strong",
  danger:
    "bg-transparent text-[#b3261e] border border-[color-mix(in_oklab,#b3261e_38%,transparent)] hover:bg-[color-mix(in_oklab,#b3261e_10%,transparent)]",
};

const SIZES: Record<ButtonSize, string> = {
  sm: "h-8 px-3 text-[0.8rem] gap-1.5 rounded-full",
  md: "h-10 px-4 text-[0.875rem] gap-2 rounded-full",
  lg: "h-12 px-6 text-[0.95rem] gap-2.5 rounded-full",
  icon: "size-10 rounded-full justify-center",
};

export function buttonClass({
  variant = "primary",
  size = "md",
  className,
}: {
  variant?: ButtonVariant;
  size?: ButtonSize;
  className?: string;
} = {}) {
  return cn(
    "inline-flex select-none items-center justify-center font-medium tracking-[-0.01em] transition-[background-color,color,opacity,box-shadow,transform,border-color] duration-200 ease-[var(--ease-out-soft)]",
    "disabled:cursor-not-allowed disabled:opacity-45",
    "active:translate-y-[0.5px]",
    VARIANTS[variant],
    SIZES[size],
    className,
  );
}

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
}

export function Button({ variant, size, className, type = "button", ...props }: ButtonProps) {
  return <button type={type} className={buttonClass({ variant, size, className })} {...props} />;
}

export function ButtonLink({
  href,
  variant,
  size,
  className,
  children,
  ...props
}: {
  href: string;
  variant?: ButtonVariant;
  size?: ButtonSize;
  className?: string;
  children: ReactNode;
} & Omit<React.ComponentProps<typeof Link>, "href" | "className" | "children">) {
  return (
    <Link href={href} className={buttonClass({ variant, size, className })} {...props}>
      {children}
    </Link>
  );
}

/* ------------------------------------------------------------------ */
/* Surfaces                                                            */
/* ------------------------------------------------------------------ */

export function Card({
  className,
  inset = true,
  strong = false,
  interactive = false,
  ...props
}: HTMLAttributes<HTMLDivElement> & {
  inset?: boolean;
  strong?: boolean;
  /** Adds a hover lift and a soft accent glow — for clickable/feature cards. */
  interactive?: boolean;
}) {
  return (
    <div
      className={cn(
        strong ? "glass-strong" : "glass",
        "relative overflow-hidden rounded-2xl",
        interactive && "lift sweep linger-ring",
        inset && "p-5 sm:p-6",
        className,
      )}
      {...props}
    />
  );
}

export function Panel({
  className,
  children,
  ...props
}: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        "rounded-2xl border border-hairline bg-[var(--surface-glass-subtle)] backdrop-blur-xl",
        className,
      )}
      {...props}
    >
      {children}
    </div>
  );
}

export function Divider({ className }: { className?: string }) {
  return <div className={cn("h-px w-full bg-[var(--hairline)]", className)} />;
}

/* ------------------------------------------------------------------ */
/* Badges and labels                                                   */
/* ------------------------------------------------------------------ */

export type Tone = "neutral" | "accent" | "positive" | "caution" | "critical";

const TONES: Record<Tone, string> = {
  neutral: "text-secondary border-hairline bg-[var(--surface-sunken)]",
  accent:
    "text-[color-mix(in_oklab,var(--accent)_82%,var(--text-primary))] border-[color-mix(in_oklab,var(--accent)_34%,transparent)] bg-[var(--accent-soft)]",
  positive:
    "text-[color-mix(in_oklab,#3a5748_82%,var(--text-primary))] border-[color-mix(in_oklab,#3a5748_34%,transparent)] bg-[color-mix(in_oklab,#3a5748_12%,transparent)]",
  caution:
    "text-[color-mix(in_oklab,#8a6531_82%,var(--text-primary))] border-[color-mix(in_oklab,#8a6531_34%,transparent)] bg-[color-mix(in_oklab,#8a6531_12%,transparent)]",
  critical:
    "text-[color-mix(in_oklab,#b3261e_84%,var(--text-primary))] border-[color-mix(in_oklab,#b3261e_34%,transparent)] bg-[color-mix(in_oklab,#b3261e_10%,transparent)]",
};

export function Badge({
  children,
  tone = "neutral",
  className,
}: {
  children: ReactNode;
  tone?: Tone;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[0.7rem] font-medium leading-none tracking-[0.01em]",
        TONES[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}

export function Eyebrow({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <p
      className={cn(
        "text-[0.68rem] font-semibold uppercase tracking-[0.18em] text-tertiary",
        className,
      )}
    >
      {children}
    </p>
  );
}

export function SectionHeading({
  eyebrow,
  title,
  description,
  align = "left",
  className,
  actions,
}: {
  eyebrow?: string;
  title: ReactNode;
  description?: ReactNode;
  align?: "left" | "center";
  className?: string;
  actions?: ReactNode;
}) {
  return (
    <div
      className={cn(
        "flex flex-col gap-3",
        align === "center" && "items-center text-center",
        actions && "sm:flex-row sm:items-end sm:justify-between",
        className,
      )}
    >
      <div className={cn("flex flex-col gap-3", align === "center" && "items-center")}>
        {eyebrow ? <Eyebrow>{eyebrow}</Eyebrow> : null}
        <h2 className="max-w-2xl text-balance text-[1.6rem] font-semibold leading-[1.15] text-primary sm:text-[2rem]">
          {title}
        </h2>
        {description ? (
          <p className="max-w-2xl text-pretty text-[0.95rem] leading-relaxed text-secondary">
            {description}
          </p>
        ) : null}
      </div>
      {actions}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Data display                                                        */
/* ------------------------------------------------------------------ */

export function Stat({
  label,
  value,
  hint,
  className,
}: {
  label: string;
  value: ReactNode;
  hint?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      <span className="text-[0.72rem] font-medium uppercase tracking-[0.14em] text-tertiary">
        {label}
      </span>
      <span className="text-[1.6rem] font-semibold leading-none tracking-[-0.03em] text-primary">
        {value}
      </span>
      {hint ? <span className="text-[0.78rem] text-tertiary">{hint}</span> : null}
    </div>
  );
}

export function Progress({
  value,
  max = 100,
  tone = "accent",
  label,
  className,
}: {
  value: number;
  max?: number;
  tone?: "accent" | "neutral";
  label?: string;
  className?: string;
}) {
  const pct = max > 0 ? Math.min(100, Math.max(0, (value / max) * 100)) : 0;
  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      {label ? (
        <span className="text-[0.75rem] font-medium text-secondary">{label}</span>
      ) : null}
      <div
        className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--surface-sunken)]"
        role="progressbar"
        aria-valuenow={Math.round(pct)}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={label}
      >
        <div
          className={cn(
            "h-full rounded-full transition-[width] duration-700 ease-[var(--ease-out-soft)]",
            tone === "accent" ? "bg-[var(--accent)]" : "bg-[var(--text-tertiary)]",
          )}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}

export function Skeleton({
  className,
  ...props
}: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        "animate-shimmer rounded-xl bg-[linear-gradient(90deg,var(--surface-sunken),var(--hairline),var(--surface-sunken))]",
        className,
      )}
      aria-hidden="true"
      {...props}
    />
  );
}

export function EmptyState({
  icon,
  title,
  description,
  action,
  className,
}: {
  icon?: ReactNode;
  title: string;
  description?: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex flex-col items-center gap-3 rounded-2xl border border-dashed border-hairline px-6 py-12 text-center",
        className,
      )}
    >
      {icon ? <div className="text-tertiary">{icon}</div> : null}
      <h3 className="text-[1rem] font-semibold text-primary">{title}</h3>
      {description ? (
        <p className="max-w-md text-[0.875rem] leading-relaxed text-secondary">{description}</p>
      ) : null}
      {action ? <div className="mt-1">{action}</div> : null}
    </div>
  );
}

/**
 * Notice used wherever Benchroom must be explicit about the limits of what it
 * produces — demo mode, derived content, unverified material, AI scoring.
 */
export function Notice({
  tone = "neutral",
  title,
  children,
  className,
  icon,
}: {
  tone?: Tone;
  title?: string;
  children: ReactNode;
  className?: string;
  icon?: ReactNode;
}) {
  return (
    <div
      className={cn(
        "flex gap-3 rounded-xl border px-4 py-3 text-[0.82rem] leading-relaxed",
        TONES[tone],
        className,
      )}
      role="note"
    >
      {icon ? <span className="mt-0.5 shrink-0">{icon}</span> : null}
      <div className="flex flex-col gap-1">
        {title ? <span className="font-semibold">{title}</span> : null}
        <span className="text-pretty opacity-90">{children}</span>
      </div>
    </div>
  );
}

export function InfoRow({
  label,
  children,
  className,
}: {
  label: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-col gap-0.5", className)}>
      <dt className="text-[0.72rem] font-medium uppercase tracking-[0.13em] text-tertiary">
        {label}
      </dt>
      <dd className="text-[0.9rem] leading-relaxed text-primary">{children}</dd>
    </div>
  );
}
