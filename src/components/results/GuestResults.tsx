"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ButtonLink, EmptyState, Skeleton } from "@/components/ui/primitives";
import { Reveal } from "@/components/ui/Reveal";
import { IconGavel, IconScales } from "@/components/ui/Icons";
import { readGuestResult, type HandoffMeta } from "@/lib/session/handoff";
import { ScorecardView, type ResultScorecard } from "@/components/results/ScorecardView";
import type { Turn } from "@/lib/types";

/**
 * Guest scorecards are never stored server-side. The courtroom hands the
 * scorecard, transcript and case identity to this page through sessionStorage,
 * so there is nothing to recover once the browser session ends.
 */
export function GuestResults() {
  const [state, setState] = useState<
    | { status: "loading" }
    | { status: "empty" }
    | { status: "ready"; scorecard: ResultScorecard; transcript: Turn[]; meta: HandoffMeta | null }
  >({ status: "loading" });

  useEffect(() => {
    const result = readGuestResult();
    if (!result) {
      setState({ status: "empty" });
      return;
    }
    setState({
      status: "ready",
      scorecard: result.scorecard,
      transcript: result.transcript,
      meta: result.meta,
    });
  }, []);

  if (state.status === "loading") {
    return (
      <div className="flex flex-col gap-6">
        <Skeleton className="h-8 w-2/3" />
        <Skeleton className="h-40 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  if (state.status === "empty") {
    return (
      <Reveal variant="up">
      <EmptyState
        icon={<IconScales className="size-6" />}
        title="No guest scorecard in this browser"
        description="Guest scorecards are held only for the current browser tab and are cleared when it closes. Sign in to keep a permanent history, or start a new session."
        action={
          <div className="flex flex-wrap items-center justify-center gap-3">
            <ButtonLink href="/practice" size="md">
              <IconGavel className="size-4" />
              Start a session
            </ButtonLink>
            <Link
              href="/signin?next=%2Fdashboard"
              className="text-[0.85rem] font-medium text-secondary underline decoration-[var(--hairline-strong)] underline-offset-4 transition-colors hover:text-primary"
            >
              Sign in for history
            </Link>
          </div>
        }
      />
      </Reveal>
    );
  }

  const meta = state.meta;
  return (
    <ScorecardView
      scorecard={state.scorecard}
      transcript={state.transcript}
      signedIn={false}
      meta={{
        slug: meta?.slug ?? null,
        title: meta?.title ?? "Your moot court session",
        shortTitle: meta?.shortTitle ?? "Session",
        citation: meta?.citation ?? "Guest session",
      }}
    />
  );
}
