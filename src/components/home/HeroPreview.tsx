"use client";

import { useMemo, useState } from "react";
import { cn } from "@/lib/utils";
import { AI_ROLE_LABELS, type AiRole } from "@/lib/types";
import { getCase } from "@/lib/cases";
import { demoOpening } from "@/lib/ai/demo-engine";
import { IconGavel, IconMic, IconMicOff } from "@/components/ui/Icons";

/**
 * The hero visual.
 *
 * It is a real preview, not a mock-up: the turn shown is the opening turn
 * Benchroom's deterministic courtroom engine actually produces for the selected
 * case and role. The caption says so, so the panel can never be mistaken for a
 * live session.
 */

const FEATURED_SLUGS = [
  "kesavananda-bharati-v-state-of-kerala",
  "maneka-gandhi-v-union-of-india",
  "navtej-singh-johar-v-union-of-india",
];

const AI_ROLE_CHOICES: AiRole[] = ["presiding-judge", "opposing-counsel", "judicial-bench"];

export function HeroPreview() {
  const [caseIndex, setCaseIndex] = useState(0);
  const [aiRole, setAiRole] = useState<AiRole>("presiding-judge");
  const [micLive, setMicLive] = useState(true);

  const mootCase = getCase(FEATURED_SLUGS[caseIndex])!;

  const turn = useMemo(
    () =>
      demoOpening({
        mootCase,
        userRole: "petitioner",
        aiRole,
        difficulty: "Intermediate",
        hideJudgment: true,
      }),
    [mootCase, aiRole],
  );

  return (
    <div className="relative">
      <div
        className="glass-strong sheen ring-soft relative animate-float-slow overflow-hidden rounded-3xl p-4 sm:p-5"
        role="figure"
        aria-label="Preview of the Benchroom courtroom interface"
      >
        {/* Session bar */}
        <div className="flex items-center gap-3">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-[var(--surface-sunken)] text-secondary">
            <IconGavel className="size-[18px]" />
          </span>
          <div className="min-w-0">
            <p className="truncate text-[0.82rem] font-medium text-primary">
              Court is in session
            </p>
            <p className="truncate text-[0.72rem] text-tertiary">
              {mootCase.shortTitle} · {mootCase.citation}
            </p>
          </div>
          <span className="ml-auto inline-flex shrink-0 items-center gap-1.5 rounded-full border border-hairline bg-[var(--surface-glass-subtle)] px-2.5 py-1 text-[0.68rem] font-medium text-secondary">
            <span className="animate-pulse-slow size-1.5 rounded-full bg-[var(--accent)]" />
            AI judge
          </span>
        </div>

        {/* AI role selector */}
        <div className="mt-4 flex flex-wrap gap-1.5" role="radiogroup" aria-label="Courtroom role shown in the preview">
          {AI_ROLE_CHOICES.map((role) => (
            <button
              key={role}
              type="button"
              role="radio"
              aria-checked={aiRole === role}
              onClick={() => setAiRole(role)}
              className={cn(
                "rounded-full border px-2.5 py-1 text-[0.7rem] font-medium transition-colors duration-200",
                aiRole === role
                  ? "border-[color-mix(in_oklab,var(--accent)_40%,transparent)] bg-[var(--accent-soft)] text-primary"
                  : "border-hairline text-tertiary hover:text-secondary",
              )}
            >
              {AI_ROLE_LABELS[role]}
            </button>
          ))}
        </div>

        {/* Turn */}
        <div className="mt-4 rounded-2xl border border-hairline bg-[var(--surface-glass-subtle)] p-3.5">
          <p className="text-[0.68rem] font-semibold uppercase tracking-[0.14em] text-tertiary">
            {AI_ROLE_LABELS[aiRole]}
          </p>
          <p
            key={`${caseIndex}-${aiRole}`}
            className="mt-2 animate-fade text-[0.875rem] leading-relaxed text-primary"
          >
            {turn.say}
          </p>
        </div>

        {/* Voice strip */}
        <div className="mt-4 flex items-center gap-3 rounded-2xl border border-hairline bg-[var(--surface-glass-subtle)] px-3.5 py-3">
          <button
            type="button"
            aria-pressed={micLive}
            aria-label={micLive ? "Mute the microphone indicator" : "Unmute the microphone indicator"}
            onClick={() => setMicLive((v) => !v)}
            className={cn(
              "grid size-9 shrink-0 place-items-center rounded-full border transition-colors duration-200",
              micLive
                ? "border-[color-mix(in_oklab,var(--accent)_42%,transparent)] bg-[var(--accent-soft)] text-primary"
                : "border-hairline bg-[var(--surface-sunken)] text-tertiary",
            )}
          >
            {micLive ? <IconMic className="size-[17px]" /> : <IconMicOff className="size-[17px]" />}
          </button>

          <div className="flex h-8 min-w-0 flex-1 items-center gap-[2px] sm:gap-[3px]" aria-hidden="true">
            {Array.from({ length: 34 }).map((_, i) => (
              <span
                key={i}
                className={cn(
                  "min-w-[2px] flex-1 rounded-full bg-[var(--text-tertiary)] transition-all duration-500",
                  i >= 18 && "max-sm:hidden",
                  micLive ? "opacity-60" : "opacity-20",
                )}
                style={{
                  height: micLive
                    ? `${18 + Math.round(Math.abs(Math.sin((i + 1) * 1.7)) * 72)}%`
                    : "12%",
                  animation: micLive
                    ? `waveBar ${900 + (i % 7) * 130}ms var(--ease-in-out-soft) infinite`
                    : undefined,
                  animationDelay: `${(i % 9) * 70}ms`,
                }}
              />
            ))}
          </div>

          <span className="shrink-0 text-[0.7rem] font-medium tabular-nums text-tertiary">
            {micLive ? "Listening" : "Muted"}
          </span>
        </div>

        {/* Case switcher */}
        <div className="mt-4 flex items-center gap-2">
          {FEATURED_SLUGS.map((slug, index) => (
            <button
              key={slug}
              type="button"
              aria-label={`Preview ${getCase(slug)!.shortTitle}`}
              aria-current={caseIndex === index}
              onClick={() => setCaseIndex(index)}
              className={cn(
                "h-1 flex-1 rounded-full transition-colors duration-300",
                caseIndex === index ? "bg-[var(--accent)]" : "bg-[var(--hairline-strong)]",
              )}
            />
          ))}
        </div>
      </div>

      <p className="mt-3 px-1 text-[0.72rem] leading-relaxed text-tertiary">
        Interface preview. The turn shown is the opening turn Benchroom&apos;s deterministic engine
        produces for this case and role — not a recording of a live session.
      </p>
    </div>
  );
}
