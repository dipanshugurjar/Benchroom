"use client";

import { memo } from "react";
import { cn } from "@/lib/utils";
import { IconGavel, IconUser } from "@/components/ui/Icons";
import type { Turn } from "@/lib/types";

/**
 * The running courtroom exchange. Memoised because the parent re-renders on
 * every microphone frame; only a change of transcript should repaint this list.
 */

function timeOf(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" });
}

export const ConversationList = memo(function ConversationList({
  turns,
  className,
}: {
  turns: Turn[];
  className?: string;
}) {
  return (
    <div className={cn("flex flex-col gap-4", className)}>
      {turns.map((turn) => {
        const isUser = turn.role === "user";
        const isSystem = turn.role === "system";
        return (
          <article
            key={turn.id}
            className={cn("flex gap-3", isUser && "flex-row-reverse")}
            aria-label={`${turn.speakerLabel}, ${timeOf(turn.createdAt)}`}
          >
            <span
              className={cn(
                "mt-0.5 grid size-8 shrink-0 place-items-center rounded-full border",
                isUser
                  ? "border-hairline bg-[var(--surface-sunken)] text-secondary"
                  : "border-[color-mix(in_oklab,var(--accent)_32%,transparent)] bg-[var(--accent-soft)] text-[color-mix(in_oklab,var(--accent)_82%,var(--text-primary))]",
              )}
              aria-hidden="true"
            >
              {isUser ? <IconUser className="size-4" /> : <IconGavel className="size-4" />}
            </span>

            <div className={cn("flex min-w-0 max-w-[46rem] flex-col gap-1.5", isUser && "items-end")}>
              <div className={cn("flex items-center gap-2 text-[0.72rem]", isUser && "flex-row-reverse")}>
                <span className="font-medium text-secondary">{turn.speakerLabel}</span>
                {turn.mode !== "system" ? (
                  <span className="text-tertiary">
                    {turn.mode === "voice" ? "spoken" : "typed"}
                  </span>
                ) : null}
                <span className="text-tertiary">{timeOf(turn.createdAt)}</span>
              </div>

              <div
                className={cn(
                  "rounded-2xl border px-4 py-3 text-[0.9rem] leading-relaxed",
                  isUser
                    ? "border-transparent bg-[var(--text-primary)] text-[var(--text-inverse)]"
                    : isSystem
                      ? "border-hairline bg-[var(--surface-glass-subtle)] text-secondary"
                      : "border-hairline bg-[var(--surface-glass)] text-primary",
                  isUser ? "rounded-tr-md" : "rounded-tl-md",
                )}
              >
                <p className="whitespace-pre-wrap text-pretty">{turn.text}</p>
              </div>

              {turn.citations.length ? (
                <ul className={cn("flex flex-wrap gap-x-3 gap-y-1", isUser && "justify-end")}>
                  {turn.citations.map((citation) => (
                    <li key={citation.url + citation.label}>
                      <a
                        href={citation.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-[0.72rem] text-tertiary underline decoration-[var(--hairline-strong)] underline-offset-4 transition-colors hover:text-secondary"
                      >
                        {citation.label}
                      </a>
                    </li>
                  ))}
                </ul>
              ) : null}

              {turn.uncertainty ? (
                <p className={cn("max-w-[46rem] text-[0.75rem] italic text-tertiary", isUser && "text-right")}>
                  {turn.uncertainty}
                </p>
              ) : null}
            </div>
          </article>
        );
      })}
    </div>
  );
});
