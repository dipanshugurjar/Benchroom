"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  Badge,
  Button,
  ButtonLink,
  Card,
  Eyebrow,
  Notice,
  Progress,
  Stat,
} from "@/components/ui/primitives";
import { Modal } from "@/components/ui/Modal";
import { Reveal } from "@/components/ui/Reveal";
import {
  IconArrowRight,
  IconChart,
  IconCheck,
  IconClose,
  IconDoc,
  IconDownload,
  IconGavel,
  IconScales,
  IconShield,
  IconSparkle,
  IconTranscript,
  IconUser,
} from "@/components/ui/Icons";
import { SCORECARD_DISCLAIMER, type Scorecard, type Turn } from "@/lib/types";
import { formatClock, formatDurationWords, percent, pluralise } from "@/lib/utils";

/**
 * The scorecard. Rendered from data the server produced (signed-in sessions) or
 * from the browser-only handoff (guest sessions). Nothing here re-scores: it
 * displays exactly what the evaluation returned, including which criteria could
 * not be assessed.
 */

export type ResultScorecard = Omit<Scorecard, "id" | "createdAt" | "userId">;

export interface ScorecardCaseMeta {
  slug: string | null;
  title: string;
  shortTitle: string;
  citation: string;
}

function ScoreRing({ value, max }: { value: number; max: number }) {
  const pct = max > 0 ? Math.min(100, Math.max(0, (value / max) * 100)) : 0;
  return (
    <div
      className="relative grid size-[8.5rem] shrink-0 place-items-center rounded-full"
      style={{
        background: `conic-gradient(var(--accent) ${pct * 3.6}deg, var(--surface-sunken) 0deg)`,
      }}
      role="img"
      aria-label={`Overall score ${value} out of ${max}`}
    >
      <div className="grid size-[6.6rem] place-items-center rounded-full bg-[var(--surface-solid)] text-center">
        <div className="flex flex-col items-center leading-none">
          <span className="text-[2rem] font-semibold tracking-[-0.04em] text-primary">
            {Math.round(pct)}
          </span>
          <span className="mt-1 text-[0.7rem] font-medium uppercase tracking-[0.14em] text-tertiary">
            {value}/{max}
          </span>
        </div>
      </div>
    </div>
  );
}

function TranscriptModal({
  open,
  onClose,
  turns,
}: {
  open: boolean;
  onClose: () => void;
  turns: Turn[];
}) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Session transcript"
      description={`${pluralise(turns.length, "turn")} as recorded during this session.`}
      size="lg"
    >
      {turns.length === 0 ? (
        <p className="text-[0.875rem] text-secondary">This session has no transcript.</p>
      ) : (
        <ol className="flex flex-col gap-4">
          {turns.map((turn) => (
            <li key={turn.id} className="flex flex-col gap-1.5">
              <div className="flex items-center gap-2">
                <span className="text-[0.72rem] font-semibold uppercase tracking-[0.12em] text-tertiary">
                  {turn.speakerLabel}
                </span>
                {turn.mode === "voice" ? (
                  <span className="text-[0.7rem] text-tertiary">· spoken</span>
                ) : null}
              </div>
              <p className="text-[0.875rem] leading-relaxed text-secondary">{turn.text}</p>
              {turn.citations.length ? (
                <div className="flex flex-wrap gap-1.5">
                  {turn.citations.map((c) => (
                    <a
                      key={c.url}
                      href={c.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 rounded-full border border-hairline px-2 py-0.5 text-[0.68rem] text-tertiary transition-colors hover:text-secondary"
                    >
                      <IconDoc className="size-3" />
                      {c.label}
                    </a>
                  ))}
                </div>
              ) : null}
            </li>
          ))}
        </ol>
      )}
    </Modal>
  );
}

function buildDownloadHtml(
  scorecard: ResultScorecard,
  meta: ScorecardCaseMeta,
  transcript: Turn[],
): string {
  const esc = (s: string) =>
    s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const pct = scorecard.scoredMax > 0 ? Math.round((scorecard.overall / scorecard.scoredMax) * 100) : 0;

  const criteria = scorecard.criteria
    .map((c) => {
      const value = c.score === null ? "Not assessed" : `${c.score}/${c.max}`;
      const evidence = c.evidence.length
        ? `<ul>${c.evidence.map((e) => `<li>“${esc(e.quote)}”</li>`).join("")}</ul>`
        : "";
      return `<section class="criterion">
        <div class="row"><strong>${esc(c.label)}</strong><span>${value}</span></div>
        <p>${esc(c.comment)}</p>${evidence}
      </section>`;
    })
    .join("");

  const list = (items: string[]) =>
    items.length ? `<ul>${items.map((i) => `<li>${esc(i)}</li>`).join("")}</ul>` : "<p>None recorded.</p>";

  const transcriptHtml = transcript
    .map(
      (t) =>
        `<div class="turn"><span class="who">${esc(t.speakerLabel)}</span><p>${esc(t.text)}</p></div>`,
    )
    .join("");

  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Benchroom scorecard — ${esc(meta.shortTitle)}</title>
<style>
  :root{color-scheme:light dark}
  body{font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Helvetica,Arial,sans-serif;
    max-width:46rem;margin:0 auto;padding:3rem 1.5rem;line-height:1.6;color:#111;background:#fff}
  h1{font-size:1.6rem;letter-spacing:-0.02em;margin:0 0 .25rem}
  h2{font-size:1rem;text-transform:uppercase;letter-spacing:.14em;color:#666;
    margin:2.5rem 0 .75rem;font-weight:600}
  .meta{color:#666;font-size:.85rem;margin:0 0 2rem}
  .total{font-size:2.6rem;font-weight:700;letter-spacing:-0.04em;margin:.5rem 0}
  .criterion{border-top:1px solid #e5e5e5;padding:1rem 0}
  .row{display:flex;justify-content:space-between;gap:1rem}
  ul{padding-left:1.1rem;margin:.5rem 0}
  li{margin:.25rem 0;color:#444}
  .turn{border-top:1px solid #eee;padding:.75rem 0}
  .who{font-size:.7rem;text-transform:uppercase;letter-spacing:.12em;color:#888;font-weight:600}
  .disclaimer{margin-top:3rem;padding:1rem;background:#f5f5f5;border-radius:.75rem;font-size:.85rem;color:#444}
  @media (prefers-color-scheme:dark){body{background:#0b0b0c;color:#f2f2f2}
    h2{color:#9a9a9a}.meta{color:#9a9a9a}.criterion{border-color:#26262a}li{color:#c9c9c9}
    .turn{border-color:#1e1e22}.who{color:#8a8a8a}.disclaimer{background:#17171a;color:#c9c9c9}}
</style></head>
<body>
  <h1>Benchroom scorecard — ${esc(meta.shortTitle)}</h1>
  <p class="meta">${esc(meta.citation)} · ${scorecard.engine === "live" ? "Live AI session" : "Demo mode session"} · ${esc(scorecard.engineLabel)}</p>

  <h2>Overall</h2>
  <p class="total">${pct} / 100</p>
  <p class="meta">Sum of assessed criteria: ${scorecard.overall} of ${scorecard.scoredMax} available marks.</p>
  ${scorecard.unavailableCriteria.length ? `<p class="meta">Not assessed: ${scorecard.unavailableCriteria.map((c) => esc(c.label)).join(", ")}. ${esc(scorecard.methodology)}</p>` : `<p class="meta">${esc(scorecard.methodology)}</p>`}

  <h2>Criteria</h2>
  ${criteria}

  <h2>Strongest argument</h2>
  ${scorecard.strongestArgument ? `<p>“${esc(scorecard.strongestArgument.quote)}”</p><p class="meta">${esc(scorecard.strongestArgument.reason)}</p>` : "<p>None identified.</p>"}

  <h2>Weakest argument</h2>
  ${scorecard.weakestArgument ? `<p>“${esc(scorecard.weakestArgument.quote)}”</p><p class="meta">${esc(scorecard.weakestArgument.reason)}</p>` : "<p>None identified.</p>"}

  <h2>Missed legal issues</h2>
  ${list(scorecard.missedIssues.map((m) => `${m.text} — ${m.note}`))}

  <h2>Incorrect legal references</h2>
  ${list(scorecard.incorrectReferences.map((r) => `${r.claim} — ${r.note}`))}

  <h2>Suggested improvements</h2>
  ${list(scorecard.improvements)}

  <h2>Suggested counterarguments</h2>
  ${list(scorecard.suggestedCounterarguments)}

  <h2>Example of a stronger argument</h2>
  ${scorecard.strongerArgumentExample ? `<p class="meta">${esc(scorecard.strongerArgumentExample.issueText)}</p><p>${esc(scorecard.strongerArgumentExample.text)}</p>` : "<p>None provided.</p>"}

  <h2>Engagement</h2>
  <p class="meta">${pluralise(scorecard.engagement.userTurns, "submission")} · ${scorecard.engagement.userWords} words · ${formatDurationWords(scorecard.engagement.speakingSeconds)} speaking · ${scorecard.engagement.coveredIssues.length} of ${scorecard.engagement.totalIssues} issues covered · ${formatDurationWords(scorecard.engagement.durationSeconds)} on the clock.</p>

  <h2>Transcript</h2>
  ${transcriptHtml || "<p>No transcript recorded.</p>"}

  <p class="disclaimer">${esc(SCORECARD_DISCLAIMER)}</p>
</body></html>`;
}

export function ScorecardView({
  scorecard,
  transcript,
  meta,
  signedIn,
}: {
  scorecard: ResultScorecard;
  transcript: Turn[];
  meta: ScorecardCaseMeta;
  signedIn: boolean;
}) {
  const [transcriptOpen, setTranscriptOpen] = useState(false);

  const practiceHref = meta.slug ? `/practice?case=${meta.slug}` : "/practice";
  const caseHref = meta.slug ? `/cases/${meta.slug}` : "/cases";

  const live = scorecard.engine === "live";
  const assessed = useMemo(
    () => scorecard.criteria.filter((c) => c.score !== null),
    [scorecard.criteria],
  );

  function download() {
    const html = buildDownloadHtml(scorecard, meta, transcript);
    const blob = new Blob([html], { type: "text/html" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `benchroom-scorecard-${meta.slug ?? "session"}.html`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="flex flex-col gap-8">
      {/* Header */}
      <Reveal as="header" variant="up" className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone={live ? "accent" : "caution"}>
            {live ? "Live AI session" : "Demo mode session"}
          </Badge>
          <Badge>{scorecard.engineLabel}</Badge>
          {!signedIn ? <Badge tone="neutral">Not saved — guest session</Badge> : null}
        </div>
        <nav aria-label="Breadcrumb" className="text-[0.8rem]">
          <Link href="/cases" className="text-tertiary transition-colors hover:text-secondary">
            Case Library
          </Link>
          <span className="mx-2 text-tertiary">/</span>
          <span className="text-secondary">{meta.shortTitle}</span>
        </nav>
        <div className="flex flex-col gap-2">
          <Eyebrow>Moot court scorecard</Eyebrow>
          <h1 className="text-balance text-[1.75rem] font-semibold leading-[1.14] tracking-[-0.035em] text-primary sm:text-[2.1rem]">
            {meta.title}
          </h1>
          <p className="text-[0.85rem] text-tertiary">{meta.citation}</p>
        </div>
      </Reveal>

      <Reveal variant="up" delay={80}>
        <Notice tone="neutral" icon={<IconSparkle className="size-4" />}>
          {SCORECARD_DISCLAIMER}
        </Notice>
      </Reveal>

      {/* Overall */}
      <Reveal variant="scale" delay={120}>
      <Card strong className="flex flex-col gap-6 sm:flex-row sm:items-center sm:gap-8">
        <ScoreRing value={scorecard.overall} max={scorecard.scoredMax} />
        <div className="flex min-w-0 flex-1 flex-col gap-4">
          <div className="flex flex-col gap-1">
            <Eyebrow>Overall</Eyebrow>
            <p className="text-[0.95rem] leading-relaxed text-secondary">
              {scorecard.overall} of {scorecard.scoredMax} available marks
              {scorecard.unavailableCriteria.length
                ? ` — ${pluralise(scorecard.unavailableCriteria.length, "criterion", "criteria")} could not be assessed and are excluded.`
                : "."}
            </p>
          </div>
          <dl className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            <Stat label="Submissions" value={scorecard.engagement.userTurns} />
            <Stat label="Words" value={scorecard.engagement.userWords} />
            <Stat
              label="Speaking"
              value={formatDurationWords(scorecard.engagement.speakingSeconds)}
            />
            <Stat
              label="Issues covered"
              value={`${scorecard.engagement.coveredIssues.length}/${scorecard.engagement.totalIssues}`}
            />
          </dl>
        </div>
      </Card>
      </Reveal>

      {/* Methodology */}
      <Reveal variant="up">
      <Card className="flex flex-col gap-3">
        <Eyebrow>How this score was calculated</Eyebrow>
        <p className="text-[0.875rem] leading-relaxed text-secondary">{scorecard.methodology}</p>
        {scorecard.unavailableCriteria.length ? (
          <ul className="flex flex-col gap-2 pt-1">
            {scorecard.unavailableCriteria.map((c) => (
              <li key={c.key} className="flex gap-2.5 text-[0.83rem] leading-relaxed text-secondary">
                <IconClose className="mt-0.5 size-4 shrink-0 text-tertiary" />
                <span>
                  <strong className="font-semibold text-primary">{c.label}</strong> — {c.reason}
                </span>
              </li>
            ))}
          </ul>
        ) : null}
      </Card>
      </Reveal>

      {/* Criteria */}
      <Reveal as="section" aria-labelledby="criteria-heading" variant="up" className="flex flex-col gap-4">
        <h2 id="criteria-heading" className="text-[1.15rem] font-semibold tracking-[-0.025em] text-primary">
          Criterion by criterion
        </h2>
        <ul className="flex flex-col gap-3">
          {scorecard.criteria.map((c) => {
            const unassessed = c.score === null;
            return (
              <li key={c.key}>
                <Card className="flex flex-col gap-3">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <span className="text-[0.95rem] font-medium text-primary">{c.label}</span>
                    <span className="inline-flex items-center gap-2">
                      {unassessed ? (
                        <Badge tone="neutral">Not assessed</Badge>
                      ) : (
                        <>
                          <span className="text-[0.95rem] font-semibold tabular-nums text-primary">
                            {c.score}
                          </span>
                          <span className="text-[0.8rem] text-tertiary">/ {c.max}</span>
                        </>
                      )}
                    </span>
                  </div>
                  {!unassessed ? (
                    <Progress value={c.score ?? 0} max={c.max} />
                  ) : null}
                  <p className="text-[0.85rem] leading-relaxed text-secondary">{c.comment}</p>
                  {c.evidence.length ? (
                    <ul className="flex flex-col gap-2">
                      {c.evidence.map((e, i) => (
                        <li
                          key={i}
                          className="rounded-lg border border-hairline bg-[var(--surface-sunken)] px-3 py-2 text-[0.8rem] italic leading-relaxed text-secondary"
                        >
                          “{e.quote}”
                        </li>
                      ))}
                    </ul>
                  ) : null}
                </Card>
              </li>
            );
          })}
        </ul>
        {assessed.length ? null : (
          <Notice tone="caution">
            None of the criteria could be assessed from this session&apos;s transcript. The overall figure
            above reflects that, and no score is invented to fill the gap.
          </Notice>
        )}
      </Reveal>

      {/* Strongest / weakest */}
      <div className="grid gap-4 sm:grid-cols-2">
        <Reveal variant="up" className="h-full">
        <Card className="flex h-full flex-col gap-3">
          <span className="inline-flex items-center gap-2 text-tertiary">
            <IconCheck className="size-4 text-[var(--accent)]" />
            <Eyebrow>Strongest argument</Eyebrow>
          </span>
          {scorecard.strongestArgument ? (
            <>
              <p className="text-[0.9rem] italic leading-relaxed text-primary">
                “{scorecard.strongestArgument.quote}”
              </p>
              <p className="text-[0.83rem] leading-relaxed text-secondary">
                {scorecard.strongestArgument.reason}
              </p>
            </>
          ) : (
            <p className="text-[0.85rem] text-tertiary">None identified in this session.</p>
          )}
        </Card>
        </Reveal>

        <Reveal variant="up" delay={80} className="h-full">
        <Card className="flex h-full flex-col gap-3">
          <span className="inline-flex items-center gap-2 text-tertiary">
            <IconClose className="size-4" />
            <Eyebrow>Weakest argument</Eyebrow>
          </span>
          {scorecard.weakestArgument ? (
            <>
              <p className="text-[0.9rem] italic leading-relaxed text-primary">
                “{scorecard.weakestArgument.quote}”
              </p>
              <p className="text-[0.83rem] leading-relaxed text-secondary">
                {scorecard.weakestArgument.reason}
              </p>
            </>
          ) : (
            <p className="text-[0.85rem] text-tertiary">None identified in this session.</p>
          )}
        </Card>
        </Reveal>
      </div>

      {/* Missed issues */}
      <Reveal as="section" aria-labelledby="missed-heading" variant="up" className="flex flex-col gap-3">
        <h2 id="missed-heading" className="text-[1.15rem] font-semibold tracking-[-0.025em] text-primary">
          Issues you did not reach
        </h2>
        {scorecard.missedIssues.length ? (
          <ul className="flex flex-col gap-3">
            {scorecard.missedIssues.map((m) => (
              <li key={m.issueId}>
                <Card className="flex flex-col gap-2">
                  <p className="text-[0.9rem] leading-relaxed text-primary">{m.text}</p>
                  <p className="text-[0.83rem] leading-relaxed text-secondary">{m.note}</p>
                </Card>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-[0.875rem] text-secondary">
            Every issue before the court was addressed at least in passing. Well covered.
          </p>
        )}
      </Reveal>

      {/* Incorrect references */}
      {scorecard.incorrectReferences.length ? (
        <Reveal as="section" aria-labelledby="incorrect-heading" variant="up" className="flex flex-col gap-3">
          <h2
            id="incorrect-heading"
            className="text-[1.15rem] font-semibold tracking-[-0.025em] text-primary"
          >
            References to check
          </h2>
          <Notice tone="caution" icon={<IconShield className="size-4" />}>
            These are flagged only where a provision or authority could not be verified against the
            case material. Always confirm the primary source before relying on it.
          </Notice>
          <ul className="flex flex-col gap-3">
            {scorecard.incorrectReferences.map((r, i) => (
              <li key={i}>
                <Card className="flex flex-col gap-2">
                  <p className="text-[0.88rem] italic leading-relaxed text-primary">“{r.claim}”</p>
                  <p className="text-[0.83rem] leading-relaxed text-secondary">{r.note}</p>
                </Card>
              </li>
            ))}
          </ul>
        </Reveal>
      ) : null}

      {/* Improvements and counterarguments */}
      <div className="grid gap-4 lg:grid-cols-2">
        <Reveal variant="up" className="h-full">
        <Card className="flex h-full flex-col gap-3">
          <span className="inline-flex items-center gap-2 text-tertiary">
            <IconChart className="size-4" />
            <Eyebrow>Suggested improvements</Eyebrow>
          </span>
          {scorecard.improvements.length ? (
            <ul className="flex flex-col gap-2.5">
              {scorecard.improvements.map((item, i) => (
                <li key={i} className="flex gap-2.5 text-[0.86rem] leading-relaxed text-secondary">
                  <IconArrowRight className="mt-0.5 size-4 shrink-0 text-[var(--hairline-strong)]" />
                  {item}
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-[0.85rem] text-tertiary">No specific improvements were identified.</p>
          )}
        </Card>
        </Reveal>

        <Reveal variant="up" delay={80} className="h-full">
        <Card className="flex h-full flex-col gap-3">
          <span className="inline-flex items-center gap-2 text-tertiary">
            <IconScales className="size-4" />
            <Eyebrow>Counterarguments to prepare</Eyebrow>
          </span>
          {scorecard.suggestedCounterarguments.length ? (
            <ul className="flex flex-col gap-2.5">
              {scorecard.suggestedCounterarguments.map((item, i) => (
                <li key={i} className="flex gap-2.5 text-[0.86rem] leading-relaxed text-secondary">
                  <IconUser className="mt-0.5 size-4 shrink-0 text-[var(--hairline-strong)]" />
                  {item}
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-[0.85rem] text-tertiary">No counterarguments were suggested.</p>
          )}
        </Card>
        </Reveal>
      </div>

      {/* Stronger argument example */}
      {scorecard.strongerArgumentExample ? (
        <Reveal variant="up">
        <Card className="flex flex-col gap-3">
          <span className="inline-flex items-center gap-2 text-tertiary">
            <IconGavel className="size-4" />
            <Eyebrow>Example of a stronger argument</Eyebrow>
          </span>
          <p className="text-[0.8rem] font-medium uppercase tracking-[0.12em] text-tertiary">
            {scorecard.strongerArgumentExample.issueText}
          </p>
          <p className="text-[0.92rem] leading-relaxed text-primary">
            {scorecard.strongerArgumentExample.text}
          </p>
        </Card>
        </Reveal>
      ) : null}

      {/* Presentation */}
      {scorecard.presentation ? (
        <Reveal variant="up">
        <Card className="flex flex-col gap-3">
          <span className="inline-flex items-center gap-2 text-tertiary">
            <IconTranscript className="size-4" />
            <Eyebrow>Presentation (observable measures only)</Eyebrow>
          </span>
          <dl className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            <Stat
              label="Pace"
              value={
                scorecard.presentation.paceWpm === null
                  ? "—"
                  : `${scorecard.presentation.paceWpm}`
              }
              hint={scorecard.presentation.paceWpm === null ? "Not measured" : "words per minute"}
            />
            <Stat
              label="Speaking time"
              value={formatDurationWords(scorecard.presentation.speakingSeconds)}
            />
            <Stat
              label="Longest pause"
              value={
                scorecard.presentation.longestPauseSeconds === null
                  ? "—"
                  : formatClock(scorecard.presentation.longestPauseSeconds)
              }
            />
            <Stat
              label="Looking away"
              value={
                scorecard.presentation.cameraFacingRatio === null
                  ? "—"
                  : `${percent(1 - scorecard.presentation.cameraFacingRatio, 1)}%`
              }
              hint={
                scorecard.presentation.cameraFacingRatio === null
                  ? "Not measured"
                  : `from ${scorecard.presentation.cameraSamples} samples`
              }
            />
          </dl>
          {scorecard.presentation.fillerWords.length ? (
            <p className="text-[0.83rem] leading-relaxed text-secondary">
              Filler words counted:{" "}
              {scorecard.presentation.fillerWords
                .map((f) => `${f.word} (${f.count})`)
                .join(", ")}
              .
            </p>
          ) : null}
          <p className="text-[0.78rem] leading-relaxed text-tertiary">
            These are measurable properties of your speech only. Benchroom does not infer
            personality, honesty, emotion or competence from your voice or appearance.
          </p>
        </Card>
        </Reveal>
      ) : null}

      {/* Actions */}
      <Reveal variant="scale">
      <Card strong className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <ButtonLink href={practiceHref} size="lg">
            <IconGavel className="size-[18px]" />
            Practice Again
          </ButtonLink>
          <ButtonLink href={caseHref} variant="secondary" size="lg">
            Review Case
          </ButtonLink>
          <Button variant="secondary" size="lg" onClick={download}>
            <IconDownload className="size-[18px]" />
            Download Scorecard
          </Button>
          <ButtonLink href="/dashboard" variant="ghost" size="lg">
            View Dashboard
          </ButtonLink>
        </div>
        {!signedIn ? (
          <Notice tone="neutral">
            This was a guest session, so the scorecard lives only in this browser tab.{" "}
            <Link
              href={`/signin?next=${encodeURIComponent(practiceHref)}`}
              className="font-medium underline decoration-[var(--hairline-strong)] underline-offset-4"
            >
              Create an account
            </Link>{" "}
            to keep your transcript and history.
          </Notice>
        ) : null}
        <Button variant="quiet" size="sm" onClick={() => setTranscriptOpen(true)} className="self-start">
          <IconTranscript className="size-4" />
          View session transcript
        </Button>
      </Card>
      </Reveal>

      <TranscriptModal
        open={transcriptOpen}
        onClose={() => setTranscriptOpen(false)}
        turns={transcript}
      />
    </div>
  );
}
