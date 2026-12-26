import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { listBookmarks, listMootSessions, listScorecards } from "@/lib/db/repo";
import { getCase } from "@/lib/cases";
import {
  AI_ROLE_LABELS,
  MODE_LABELS,
  ROLE_LABELS,
  SCORING_CRITERIA,
  type CriterionKey,
} from "@/lib/types";
import {
  Badge,
  ButtonLink,
  Card,
  EmptyState,
  Eyebrow,
  Notice,
  Progress,
  SectionHeading,
  Stat,
} from "@/components/ui/primitives";
import {
  IconBookmarkFilled,
  IconChart,
  IconGavel,
  IconScales,
} from "@/components/ui/Icons";
import { SessionList, type DashboardSession } from "@/components/dashboard/SessionList";
import { Reveal } from "@/components/ui/Reveal";
import { difficultyTone, formatDurationWords } from "@/lib/utils";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Performance",
  description:
    "Your Benchroom dashboard: practice history, average and highest scores, total practice time, bookmarked cases and areas to improve.",
};

function ScoreTrend({ points }: { points: { pct: number; label: string }[] }) {
  if (points.length === 0) return null;
  const maxIndex = points.length - 1;
  return (
    <div
      className="flex items-end gap-1.5"
      role="img"
      aria-label={`Score trend across the last ${points.length} scored sessions, from ${points[0].pct} to ${points[maxIndex].pct} out of 100.`}
    >
      {points.map((point, i) => (
        <div key={i} className="flex min-w-0 flex-1 flex-col items-center gap-1.5">
          <div className="flex h-24 w-full items-end">
            <div
              className="w-full rounded-t-md bg-[var(--accent)] transition-[height] duration-500"
              style={{ height: `${Math.max(4, point.pct)}%`, opacity: 0.45 + (point.pct / 100) * 0.55 }}
            />
          </div>
          <span className="text-[0.62rem] tabular-nums text-tertiary">{point.pct}</span>
        </div>
      ))}
    </div>
  );
}

export default async function DashboardPage() {
  const user = await getCurrentUser();
  if (!user) redirect(`/signin?next=${encodeURIComponent("/dashboard")}`);

  const [sessions, scorecards, bookmarks] = await Promise.all([
    listMootSessions(user.id),
    listScorecards(user.id),
    listBookmarks(user.id),
  ]);

  const scorecardBySession = new Map(scorecards.map((s) => [s.sessionId, s]));

  // Session view models
  const modelled: DashboardSession[] = sessions.map((s) => {
    const scorecard = scorecardBySession.get(s.id);
    const pct =
      scorecard && scorecard.scoredMax > 0
        ? Math.round((scorecard.overall / scorecard.scoredMax) * 100)
        : null;
    const mootCase = getCase(s.config.caseSlug);
    return {
      id: s.id,
      status: s.status,
      caseSlug: s.config.caseSlug,
      caseShortTitle:
        mootCase?.shortTitle ?? s.caseSnapshot.title.split(" v. ")[0] ?? s.caseSnapshot.title,
      citation: s.caseSnapshot.citation,
      startedAt: s.startedAt,
      endedAt: s.endedAt ?? null,
      elapsedSeconds: s.elapsedSeconds,
      userRoleLabel: ROLE_LABELS[s.config.userRole],
      aiRoleLabel: AI_ROLE_LABELS[s.config.aiRole],
      modeLabel: MODE_LABELS[s.config.mode],
      coveredIssueCount: s.coveredIssueIds.length,
      totalIssues: s.caseSnapshot.issues.length,
      engine: s.engine,
      score: scorecard && pct !== null ? { overall: scorecard.overall, scoredMax: scorecard.scoredMax, pct } : null,
    };
  });

  const scoredSessions = modelled.filter((s) => s.score !== null);
  const avgPct = scoredSessions.length
    ? Math.round(scoredSessions.reduce((sum, s) => sum + (s.score?.pct ?? 0), 0) / scoredSessions.length)
    : null;
  const bestPct = scoredSessions.length
    ? Math.max(...scoredSessions.map((s) => s.score?.pct ?? 0))
    : null;
  const totalSeconds = sessions.reduce((sum, s) => sum + s.elapsedSeconds, 0);
  const casesCompleted = new Set(scoredSessions.map((s) => s.caseSlug)).size;

  // Performance over time: oldest to newest of the most recent twelve
  const trend = [...scoredSessions]
    .sort((a, b) => (a.endedAt ?? a.startedAt).localeCompare(b.endedAt ?? b.startedAt))
    .slice(-12)
    .map((s) => ({ pct: s.score?.pct ?? 0, label: s.caseShortTitle }));

  // Areas for improvement: average the ratio per criterion across scorecards
  const accuracy: { key: CriterionKey; label: string; avg: number; count: number }[] = [];
  for (const criterion of SCORING_CRITERIA) {
    let sum = 0;
    let count = 0;
    for (const card of scorecards) {
      const c = card.criteria.find((x) => x.key === criterion.key);
      if (c && c.score !== null && c.max > 0) {
        sum += c.score / c.max;
        count += 1;
      }
    }
    if (count > 0) {
      accuracy.push({
        key: criterion.key,
        label: criterion.label,
        avg: Math.round((sum / count) * 100),
        count,
      });
    }
  }
  const weakest = [...accuracy].sort((a, b) => a.avg - b.avg).slice(0, 3);

  const firstName = user.name.split(/\s+/)[0] || "there";

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-10 sm:px-6 sm:py-14">
      <Reveal as="header" variant="up" className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex flex-col gap-2">
          <Eyebrow>Performance</Eyebrow>
          <h1 className="text-balance text-[1.9rem] font-semibold leading-[1.12] tracking-[-0.035em] text-primary sm:text-[2.2rem]">
            Welcome back, {firstName}.
          </h1>
          <p className="max-w-xl text-[0.95rem] leading-relaxed text-secondary">
            Every session you complete is scored and kept here, so you can see your advocacy
            improving over time.
          </p>
        </div>
        <ButtonLink href="/practice" size="lg" className="shrink-0">
          <IconGavel className="size-[18px]" />
          Start New Moot
        </ButtonLink>
      </Reveal>

      {/* Stats */}
      <Reveal as="section" aria-label="Practice statistics" variant="up" delay={90} className="mt-8">
        <Card strong className="grid grid-cols-2 gap-6 sm:grid-cols-3 lg:grid-cols-5">
          <Stat
            label="Average score"
            value={avgPct === null ? "—" : `${avgPct}`}
            hint={avgPct === null ? "No scored sessions yet" : "out of 100"}
          />
          <Stat
            label="Highest score"
            value={bestPct === null ? "—" : `${bestPct}`}
            hint={bestPct === null ? "—" : "out of 100"}
          />
          <Stat label="Total practice" value={formatDurationWords(totalSeconds)} />
          <Stat label="Cases completed" value={casesCompleted} />
          <Stat label="Bookmarked cases" value={bookmarks.length} />
        </Card>
      </Reveal>

      {/* Trend + improvement */}
      <div className="mt-6 grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <Reveal variant="up" delay={140} className="h-full">
        <Card className="flex h-full flex-col gap-5">
          <div className="flex items-center justify-between gap-3">
            <span className="inline-flex items-center gap-2 text-tertiary">
              <IconChart className="size-4" />
              <Eyebrow>Performance over time</Eyebrow>
            </span>
            {scoredSessions.length ? (
              <span className="text-[0.75rem] text-tertiary">
                Last {trend.length} scored {trend.length === 1 ? "session" : "sessions"}
              </span>
            ) : null}
          </div>
          {trend.length ? (
            <ScoreTrend points={trend} />
          ) : (
            <EmptyState
              icon={<IconChart className="size-5" />}
              title="No scores to chart yet"
              description="Complete a session through the courtroom and your scores will appear here."
              className="border-none px-0 py-6"
            />
          )}
        </Card>
        </Reveal>

        <Reveal variant="up" delay={200} className="h-full">
        <Card className="flex h-full flex-col gap-4">
          <span className="inline-flex items-center gap-2 text-tertiary">
            <IconScales className="size-4" />
            <Eyebrow>Areas for improvement</Eyebrow>
          </span>
          {weakest.length ? (
            <ul className="flex flex-col gap-4">
              {weakest.map((c) => (
                <li key={c.key} className="flex flex-col gap-1.5">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-[0.85rem] font-medium text-primary">{c.label}</span>
                    <span className="text-[0.8rem] tabular-nums text-tertiary">{c.avg}%</span>
                  </div>
                  <Progress value={c.avg} max={100} />
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-[0.85rem] leading-relaxed text-secondary">
              Once you have completed a few sessions, your weakest criteria across them will be
              summarised here.
            </p>
          )}
        </Card>
        </Reveal>
      </div>

      {/* Session history */}
      <Reveal as="section" aria-label="Session history" variant="up" className="mt-12 flex flex-col gap-5">
        <SectionHeading
          title="Session history"
          description="Full transcripts and scorecards for every moot you have practised."
        />
        <SessionList sessions={modelled} />
      </Reveal>

      {/* Bookmarks */}
      <Reveal as="section" aria-label="Bookmarked cases" variant="up" className="mt-12 flex flex-col gap-5">
        <SectionHeading
          title="Bookmarked cases"
          description="Cases you have saved from the library."
        />
        {bookmarks.length === 0 ? (
          <EmptyState
            icon={<IconBookmarkFilled className="size-5" />}
            title="No bookmarks yet"
            description="Bookmark cases from the library to keep them close at hand."
            action={
              <ButtonLink href="/cases" variant="secondary" size="md">
                Browse the library
              </ButtonLink>
            }
          />
        ) : (
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {bookmarks.map((bookmark) => {
              const mootCase = getCase(bookmark.caseSlug);
              if (!mootCase) return null;
              return (
                <li key={bookmark.id}>
                  <Link href={`/cases/${mootCase.slug}`} className="block h-full">
                    <Card className="flex h-full flex-col gap-3 transition-colors hover:border-hairline-strong">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge tone="accent">{mootCase.primaryCategory}</Badge>
                        <Badge tone={difficultyTone(mootCase.difficulty)}>{mootCase.difficulty}</Badge>
                      </div>
                      <h3 className="text-[0.95rem] font-medium text-primary">
                        {mootCase.shortTitle}
                      </h3>
                      <p className="text-[0.78rem] text-tertiary">
                        {mootCase.year} · {mootCase.citation}
                      </p>
                    </Card>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </Reveal>

      <Reveal variant="up">
        <Notice tone="neutral" className="mt-10">
          Scores shown here are practice feedback produced by Benchroom. They are not official
          competition results and carry no legal weight.
        </Notice>
      </Reveal>
    </div>
  );
}
