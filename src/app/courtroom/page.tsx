import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { getCase } from "@/lib/cases";
import { getMootSession, listTurns } from "@/lib/db/repo";
import { guestOpening } from "@/lib/session/runtime";
import {
  CourtroomShell,
  type CourtroomCase,
  type CourtroomConfig,
} from "@/components/courtroom/CourtroomShell";
import { ButtonLink } from "@/components/ui/primitives";
import {
  AI_ROLES,
  DIFFICULTIES,
  PRACTICE_MODES,
  PRACTICE_ROLES,
  type AiRole,
  type Difficulty,
  type MootCase,
  type PracticeMode,
  type PracticeRole,
} from "@/lib/types";

export const metadata: Metadata = {
  title: "Courtroom",
  description: "Argue before an AI bench with live voice, transcription and a running transcript.",
};

export const dynamic = "force-dynamic";

function courtCaseFrom(mootCase: MootCase): CourtroomCase {
  return {
    slug: mootCase.slug,
    title: mootCase.title,
    shortTitle: mootCase.shortTitle,
    citation: mootCase.citation,
    year: mootCase.year,
    court: mootCase.court,
    primaryCategory: mootCase.primaryCategory,
    difficulty: mootCase.difficulty,
    issues: mootCase.issues.map((issue) => ({ id: issue.id, text: issue.text })),
    provisions: mootCase.provisions.map((provision) => ({
      label: provision.label,
      note: provision.note,
    })),
    materialFacts: mootCase.materialFacts,
    verified: mootCase.verification.status === "verified",
  };
}

function one(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

const asRole = (value: string | undefined): PracticeRole | null =>
  value && (PRACTICE_ROLES as readonly string[]).includes(value) ? (value as PracticeRole) : null;
const asAiRole = (value: string | undefined): AiRole | null =>
  value && (AI_ROLES as readonly string[]).includes(value) ? (value as AiRole) : null;
const asDifficulty = (value: string | undefined): Difficulty | null =>
  value && (DIFFICULTIES as readonly string[]).includes(value)
    ? (value as Difficulty)
    : null;
const asMode = (value: string | undefined): PracticeMode | null =>
  value && (PRACTICE_MODES as readonly string[]).includes(value)
    ? (value as PracticeMode)
    : null;

function Problem({
  title,
  body,
  action,
}: {
  title: string;
  body: string;
  action: { href: string; label: string };
}) {
  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-lg flex-col items-center justify-center gap-5 px-6 text-center">
      <h1 className="text-balance text-[1.4rem] font-semibold tracking-[-0.03em] text-primary">
        {title}
      </h1>
      <p className="text-pretty text-[0.9rem] leading-relaxed text-secondary">{body}</p>
      <div className="flex flex-wrap items-center justify-center gap-3">
        <ButtonLink href={action.href} size="md">
          {action.label}
        </ButtonLink>
        <Link
          href="/cases"
          className="text-[0.85rem] text-secondary underline decoration-[var(--hairline-strong)] underline-offset-4 transition-colors hover:text-primary"
        >
          Browse the case library
        </Link>
      </div>
    </div>
  );
}

export default async function CourtroomPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const sessionId = one(params.session);

  /* ---------------- Persisted session (signed in) ---------------- */
  if (sessionId) {
    const user = await getCurrentUser();
    if (!user) {
      redirect(`/signin?next=${encodeURIComponent(`/courtroom?session=${sessionId}`)}`);
    }

    const session = await getMootSession(sessionId);
    if (!session || session.userId !== user.id) {
      return (
        <Problem
          title="That session could not be found"
          body="It may have been deleted, or it may belong to another account. Start a fresh session and your new practice will appear in your history."
          action={{ href: "/practice", label: "Start a new session" }}
        />
      );
    }

    const mootCase = getCase(session.config.caseSlug);
    if (!mootCase) {
      return (
        <Problem
          title="That case is not in the library"
          body="The case this session was built from is no longer in the Benchroom library."
          action={{ href: "/practice", label: "Start a new session" }}
        />
      );
    }

    const turns = await listTurns(session.id);
    const config: CourtroomConfig = {
      caseSlug: session.config.caseSlug,
      userRole: session.config.userRole,
      aiRole: session.config.aiRole,
      difficulty: session.config.difficulty,
      mode: session.config.mode,
      durationMinutes: session.config.durationMinutes,
      hideJudgment: session.config.hideJudgment,
      cameraEnabled: session.config.cameraEnabled,
    };

    return (
      <CourtroomShell
        variant="persisted"
        sessionId={session.id}
        config={config}
        caseData={courtCaseFrom(mootCase)}
        initialTurns={turns}
        initialCoveredIssueIds={session.coveredIssueIds}
        notice={null}
        signedIn
      />
    );
  }

  /* ---------------- Guest session (no account) ---------------- */
  const slug = one(params.case);
  const mootCase = slug ? getCase(slug) : undefined;
  if (!mootCase) {
    return (
      <Problem
        title="No case selected"
        body="Choose a case from the library, set up your session, and the courtroom will open here."
        action={{ href: "/practice", label: "Choose a case" }}
      />
    );
  }

  const userRole = asRole(one(params.role)) ?? mootCase.roles[0];
  if (!mootCase.roles.includes(userRole)) {
    return (
      <Problem
        title="That role does not arise on these facts"
        body="The role you asked for is not one the parties in this dispute can take. Set the session up again and pick a role offered for this case."
        action={{ href: `/practice?case=${mootCase.slug}`, label: "Reconfigure the session" }}
      />
    );
  }

  const aiRole = asAiRole(one(params.ai)) ?? "opposing-counsel";
  const difficulty = asDifficulty(one(params.difficulty)) ?? mootCase.difficulty;
  const mode = asMode(one(params.mode)) ?? "text";
  const parsedDuration = Number.parseInt(one(params.duration) ?? "", 10);
  const durationMinutes = Number.isFinite(parsedDuration)
    ? [5, 10, 15, 30, 0].includes(parsedDuration)
      ? parsedDuration
      : 10
    : 10;
  const hideJudgment =
    one(params.hide) !== undefined
      ? one(params.hide) === "1"
      : mootCase.hideJudgmentByDefault;
  const cameraEnabled = mode === "voice-camera" && one(params.camera) === "1";

  const opening = await guestOpening({
    caseSlug: mootCase.slug,
    userRole,
    aiRole,
    difficulty,
    mode,
    hideJudgment,
    durationMinutes,
  });

  const config: CourtroomConfig = {
    caseSlug: mootCase.slug,
    userRole,
    aiRole,
    difficulty,
    mode,
    durationMinutes,
    hideJudgment,
    cameraEnabled,
  };

  return (
    <CourtroomShell
      variant="guest"
      config={config}
      caseData={courtCaseFrom(mootCase)}
      initialTurns={[opening.turn]}
      initialCoveredIssueIds={[]}
      notice={opening.notice ?? null}
      signedIn={false}
    />
  );
}
