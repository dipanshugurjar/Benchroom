"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Badge,
  Button,
  ButtonLink,
  Card,
  EmptyState,
  Notice,
} from "@/components/ui/primitives";
import { Modal } from "@/components/ui/Modal";
import { IconGavel, IconScales, IconTrash } from "@/components/ui/Icons";
import { formatDateTime, formatDurationWords } from "@/lib/utils";
import type { SessionStatus } from "@/lib/types";

export interface DashboardSession {
  id: string;
  status: SessionStatus;
  caseSlug: string;
  caseShortTitle: string;
  citation: string;
  startedAt: string;
  endedAt: string | null;
  elapsedSeconds: number;
  userRoleLabel: string;
  aiRoleLabel: string;
  modeLabel: string;
  coveredIssueCount: number;
  totalIssues: number;
  engine: "live" | "demo";
  score: { overall: number; scoredMax: number; pct: number } | null;
}

function ScorePill({ score }: { score: DashboardSession["score"] }) {
  if (!score) return <Badge tone="neutral">Not scored</Badge>;
  const tone = score.pct >= 70 ? "positive" : score.pct >= 45 ? "caution" : "critical";
  return (
    <Badge tone={tone}>
      {score.pct} / 100
    </Badge>
  );
}

export function SessionList({ sessions }: { sessions: DashboardSession[] }) {
  const router = useRouter();
  const [target, setTarget] = useState<DashboardSession | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function confirmDelete() {
    if (!target) return;
    setDeleting(true);
    setError(null);
    try {
      const res = await fetch(`/api/sessions/${target.id}`, { method: "DELETE" });
      if (!res.ok) {
        const payload = (await res.json().catch(() => null)) as { error?: string } | null;
        throw new Error(payload?.error ?? "That session could not be deleted.");
      }
      setTarget(null);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "That session could not be deleted.");
    } finally {
      setDeleting(false);
    }
  }

  if (sessions.length === 0) {
    return (
      <EmptyState
        icon={<IconScales className="size-6" />}
        title="No sessions yet"
        description="Your practice sessions, transcripts and scorecards will appear here once you complete your first moot."
        action={
          <ButtonLink href="/practice" size="md">
            <IconGavel className="size-4" />
            Start your first moot
          </ButtonLink>
        }
      />
    );
  }

  return (
    <div className="flex flex-col gap-3">
      {error ? <Notice tone="critical">{error}</Notice> : null}
      <ul className="flex flex-col gap-3">
        {sessions.map((session) => (
          <li key={session.id}>
            <Card className="flex flex-col gap-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex min-w-0 flex-col gap-1.5">
                  <Link
                    href={`/cases/${session.caseSlug}`}
                    className="truncate text-[0.98rem] font-medium text-primary transition-colors hover:text-secondary"
                  >
                    {session.caseShortTitle}
                  </Link>
                  <p className="text-[0.78rem] text-tertiary">
                    {session.citation} · {formatDateTime(session.startedAt)}
                  </p>
                </div>
                <ScorePill score={session.score} />
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <Badge>{session.userRoleLabel}</Badge>
                <Badge>vs {session.aiRoleLabel}</Badge>
                <Badge>{session.modeLabel}</Badge>
                {session.engine === "demo" ? <Badge tone="caution">Demo mode</Badge> : null}
                {session.status === "active" ? <Badge tone="accent">In progress</Badge> : null}
              </div>

              <dl className="flex flex-wrap gap-x-6 gap-y-2 text-[0.8rem] text-secondary">
                <div className="flex items-center gap-1.5">
                  <dt className="text-tertiary">Duration</dt>
                  <dd className="tabular-nums">{formatDurationWords(session.elapsedSeconds)}</dd>
                </div>
                <div className="flex items-center gap-1.5">
                  <dt className="text-tertiary">Issues covered</dt>
                  <dd className="tabular-nums">
                    {session.coveredIssueCount}/{session.totalIssues}
                  </dd>
                </div>
              </dl>

              <div className="flex flex-wrap items-center gap-2">
                {session.score ? (
                  <ButtonLink href={`/results?session=${session.id}`} size="sm">
                    View scorecard
                  </ButtonLink>
                ) : session.status === "active" ? (
                  <ButtonLink href={`/courtroom?session=${session.id}`} size="sm">
                    Resume session
                  </ButtonLink>
                ) : (
                  <ButtonLink href={`/practice?case=${session.caseSlug}`} size="sm">
                    Practise this case
                  </ButtonLink>
                )}
                <ButtonLink
                  href={`/cases/${session.caseSlug}`}
                  variant="ghost"
                  size="sm"
                >
                  Review case
                </ButtonLink>
                <Button
                  variant="ghost"
                  size="sm"
                  className="ml-auto text-tertiary hover:text-[#b3261e]"
                  onClick={() => {
                    setError(null);
                    setTarget(session);
                  }}
                >
                  <IconTrash className="size-4" />
                  Delete
                </Button>
              </div>
            </Card>
          </li>
        ))}
      </ul>

      <Modal
        open={Boolean(target)}
        onClose={() => {
          if (!deleting) setTarget(null);
        }}
        title="Delete this session?"
        description="This permanently removes the session, its transcript and its scorecard. This cannot be undone."
        size="sm"
        footer={
          <>
            <Button variant="ghost" size="md" onClick={() => setTarget(null)} disabled={deleting}>
              Cancel
            </Button>
            <Button variant="danger" size="md" onClick={confirmDelete} disabled={deleting}>
              {deleting ? "Deleting…" : "Delete session"}
            </Button>
          </>
        }
      >
        {target ? (
          <p className="text-[0.875rem] leading-relaxed text-secondary">
            {target.caseShortTitle} · {formatDateTime(target.startedAt)}
          </p>
        ) : null}
      </Modal>
    </div>
  );
}
