import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { getScorecardBySession, getMootSession, listTurns } from "@/lib/db/repo";
import { ButtonLink, Card, EmptyState, Notice } from "@/components/ui/primitives";
import { IconGavel, IconScales } from "@/components/ui/Icons";
import { ScorecardView } from "@/components/results/ScorecardView";
import { GuestResults } from "@/components/results/GuestResults";
import { Reveal } from "@/components/ui/Reveal";
import { formatDateTime } from "@/lib/utils";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Scorecard",
  description:
    "Your moot court scorecard: an overall score, criterion-by-criterion feedback grounded in your transcript, and concrete ways to improve.",
};

export default async function ResultsPage({
  searchParams,
}: {
  searchParams: Promise<{ session?: string; guest?: string }>;
}) {
  const { session: sessionId, guest } = await searchParams;

  return (
    <div className="mx-auto w-full max-w-4xl px-4 py-10 sm:px-6 sm:py-14">
      {sessionId ? (
        <PersistedResult sessionId={sessionId} />
      ) : guest ? (
        <GuestResults />
      ) : (
        <Reveal variant="up">
        <EmptyState
          icon={<IconScales className="size-6" />}
          title="No scorecard to show"
          description="Open a scorecard from your dashboard, or start a practice session to produce one."
          action={
            <div className="flex flex-wrap items-center justify-center gap-3">
              <ButtonLink href="/practice" size="md">
                <IconGavel className="size-4" />
                Start Mooting
              </ButtonLink>
              <Link
                href="/dashboard"
                className="text-[0.85rem] font-medium text-secondary underline decoration-[var(--hairline-strong)] underline-offset-4 transition-colors hover:text-primary"
              >
                Go to dashboard
              </Link>
            </div>
          }
        />
        </Reveal>
      )}
    </div>
  );
}

async function PersistedResult({ sessionId }: { sessionId: string }) {
  const user = await getCurrentUser();
  if (!user) {
    redirect(`/signin?next=${encodeURIComponent(`/results?session=${sessionId}`)}`);
  }

  const session = await getMootSession(sessionId);
  if (!session || session.userId !== user.id) {
    return (
      <Reveal variant="up">
      <EmptyState
        icon={<IconScales className="size-6" />}
        title="That session could not be found"
        description="It may have been deleted, or it belongs to another account."
        action={<ButtonLink href="/dashboard" size="md">Back to dashboard</ButtonLink>}
      />
      </Reveal>
    );
  }

  const [scorecard, transcript] = await Promise.all([
    getScorecardBySession(sessionId),
    listTurns(sessionId),
  ]);

  if (!scorecard) {
    return (
      <Reveal variant="up" className="flex flex-col gap-5">
        <Card className="flex flex-col gap-3">
          <h1 className="text-[1.35rem] font-semibold tracking-[-0.03em] text-primary">
            {session.caseSnapshot.title}
          </h1>
          <p className="text-[0.85rem] text-tertiary">
            {session.caseSnapshot.citation} · started {formatDateTime(session.startedAt)}
          </p>
        </Card>
        <Notice tone="caution" title="This session has not been scored yet">
          The session was not ended through the courtroom, so no scorecard was produced. You can
          still review the transcript, or practise the case again to get a fresh scorecard.
        </Notice>
        <div className="flex flex-wrap gap-3">
          <ButtonLink href={`/practice?case=${session.config.caseSlug}`} size="md">
            <IconGavel className="size-4" />
            Practise again
          </ButtonLink>
          <ButtonLink
            href={`/cases/${session.config.caseSlug}`}
            variant="secondary"
            size="md"
          >
            Review case
          </ButtonLink>
        </div>
      </Reveal>
    );
  }

  return (
    <ScorecardView
      scorecard={scorecard}
      transcript={transcript}
      signedIn
      meta={{
        slug: session.config.caseSlug,
        title: session.caseSnapshot.title,
        shortTitle: session.caseSnapshot.title.split(" v. ")[0] ?? session.caseSnapshot.title,
        citation: session.caseSnapshot.citation,
      }}
    />
  );
}
