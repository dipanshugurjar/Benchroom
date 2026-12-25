import type {
  InputHTMLAttributes,
  ReactNode,
  SelectHTMLAttributes,
  TextareaHTMLAttributes,
} from "react";
import { cn } from "@/lib/utils";

const CONTROL =
  "w-full rounded-xl border border-hairline bg-[var(--surface-solid)] px-3.5 py-2.5 text-[0.9rem] text-primary transition-[border-color,box-shadow] duration-200 placeholder:text-tertiary focus:border-[color-mix(in_oklab,var(--accent)_50%,var(--hairline))] focus:outline-none disabled:opacity-50";

export function Field({
  label,
  htmlFor,
  hint,
  error,
  optional,
  children,
  className,
}: {
  label: string;
  htmlFor?: string;
  hint?: ReactNode;
  error?: string | null;
  optional?: boolean;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-col gap-2", className)}>
      <label
        htmlFor={htmlFor}
        className="flex items-baseline justify-between gap-3 text-[0.82rem] font-medium text-primary"
      >
        <span>{label}</span>
        {optional ? (
          <span className="text-[0.72rem] font-normal text-tertiary">Optional</span>
        ) : null}
      </label>
      {children}
      {hint && !error ? (
        <p className="text-[0.78rem] leading-relaxed text-tertiary">{hint}</p>
      ) : null}
      {error ? (
        <p className="text-[0.78rem] leading-relaxed text-[#b3261e]" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}

export function TextInput({
  className,
  ...props
}: InputHTMLAttributes<HTMLInputElement>) {
  return <input className={cn(CONTROL, className)} {...props} />;
}

export function TextArea({
  className,
  rows = 4,
  ...props
}: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <textarea
      rows={rows}
      className={cn(CONTROL, "resize-y leading-relaxed", className)}
      {...props}
    />
  );
}

export function Select({
  className,
  children,
  ...props
}: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select className={cn(CONTROL, "appearance-none pr-9", className)} {...props}>
      {children}
    </select>
  );
}

export function Switch({
  checked,
  onChange,
  label,
  description,
  id,
  disabled,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
  description?: ReactNode;
  id: string;
  disabled?: boolean;
}) {
  return (
    <div className="flex items-start justify-between gap-4">
      <div className="flex flex-col gap-1">
        <label htmlFor={id} className="text-[0.875rem] font-medium text-primary">
          {label}
        </label>
        {description ? (
          <p className="max-w-md text-[0.8rem] leading-relaxed text-tertiary">{description}</p>
        ) : null}
      </div>
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={cn(
          "relative mt-0.5 inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors duration-300 ease-[var(--ease-out-soft)] disabled:opacity-50",
          checked
            ? "border-transparent bg-[var(--accent)]"
            : "border-hairline bg-[var(--surface-sunken)]",
        )}
      >
        <span
          className={cn(
            "absolute size-4 rounded-full bg-white shadow-sm transition-transform duration-300 ease-[var(--ease-out-soft)]",
            checked ? "translate-x-[1.4rem]" : "translate-x-[0.2rem]",
          )}
        />
      </button>
    </div>
  );
}

export interface ChoiceOption<T extends string | number> {
  value: T;
  label: string;
  description?: string;
  meta?: string;
  disabled?: boolean;
}

/** Accessible radio group rendered as selectable cards. */
export function ChoiceGroup<T extends string | number>({
  name,
  legend,
  hint,
  options,
  value,
  onChange,
  columns = 2,
  disabled,
}: {
  name: string;
  legend: string;
  hint?: ReactNode;
  options: ChoiceOption<T>[];
  value: T | null;
  onChange: (next: T) => void;
  columns?: 1 | 2 | 3;
  disabled?: boolean;
}) {
  return (
    <fieldset className="flex flex-col gap-3" disabled={disabled}>
      <legend className="flex flex-col gap-1">
        <span className="text-[0.82rem] font-medium text-primary">{legend}</span>
        {hint ? (
          <span className="text-[0.78rem] leading-relaxed text-tertiary">{hint}</span>
        ) : null}
      </legend>
      <div
        className={cn(
          "grid gap-2.5",
          columns === 1 && "grid-cols-1",
          columns === 2 && "grid-cols-1 sm:grid-cols-2",
          columns === 3 && "grid-cols-1 sm:grid-cols-2 lg:grid-cols-3",
        )}
      >
        {options.map((option) => {
          const selected = value === option.value;
          return (
            <label
              key={String(option.value)}
              className={cn(
                "group flex cursor-pointer flex-col gap-1.5 rounded-xl border px-4 py-3.5 transition-[border-color,background-color,box-shadow] duration-200",
                selected
                  ? "border-[color-mix(in_oklab,var(--accent)_52%,transparent)] bg-[var(--accent-soft)]"
                  : "border-hairline bg-[var(--surface-glass-subtle)] hover:border-hairline-strong",
                option.disabled && "cursor-not-allowed opacity-45",
              )}
            >
              <span className="flex items-center gap-2.5">
                <span
                  className={cn(
                    "grid size-4 place-items-center rounded-full border transition-colors duration-200",
                    selected ? "border-[var(--accent)]" : "border-hairline-strong",
                  )}
                  aria-hidden="true"
                >
                  {selected ? (
                    <span className="size-2 rounded-full bg-[var(--accent)]" />
                  ) : null}
                </span>
                <input
                  type="radio"
                  name={name}
                  value={String(option.value)}
                  checked={selected}
                  disabled={option.disabled}
                  onChange={() => onChange(option.value)}
                  className="sr-only"
                />
                <span className="text-[0.875rem] font-medium text-primary">{option.label}</span>
                {option.meta ? (
                  <span className="ml-auto text-[0.72rem] font-medium uppercase tracking-[0.1em] text-tertiary">
                    {option.meta}
                  </span>
                ) : null}
              </span>
              {option.description ? (
                <span className="pl-[1.65rem] text-[0.79rem] leading-relaxed text-secondary">
                  {option.description}
                </span>
              ) : null}
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}

/** Compact segmented control, used for filters and small switches. */
export function SegmentedControl<T extends string>({
  label,
  options,
  value,
  onChange,
  className,
}: {
  label: string;
  options: { value: T; label: string }[];
  value: T;
  onChange: (next: T) => void;
  className?: string;
}) {
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className={cn(
        "inline-flex flex-wrap gap-0.5 rounded-full border border-hairline bg-[var(--surface-glass-subtle)] p-0.5 backdrop-blur-xl",
        className,
      )}
    >
      {options.map((option) => {
        const selected = value === option.value;
        return (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={selected}
            onClick={() => onChange(option.value)}
            className={cn(
              "rounded-full px-3 py-1.5 text-[0.78rem] font-medium transition-colors duration-200",
              selected
                ? "bg-[var(--surface-solid)] text-primary shadow-[var(--shadow-ambient)]"
                : "text-tertiary hover:text-secondary",
            )}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
