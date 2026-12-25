import type { Metadata } from "next";
import { getCase } from "@/lib/cases";
import { getCurrentPublicUser } from "@/lib/auth/session";
import { CasePicker } from "@/components/practice/CasePicker";
import { PracticeSetup, type SetupCase } from "@/components/practice/PracticeSetup";

export const metadata: Metadata = {
  title: "Practice",
  description:
    "Configure a moot court session: choose your role, the AI's role, difficulty, mode and duration, then enter the courtroom.",
};

export default async function PracticePage({
  searchParams,
}: {
  searchParams: Promise<{ case?: string }>;
}) {
  const { case: slug } = await searchParams;
  const mootCase = slug ? getCase(slug) : undefined;

  if (!mootCase) return <CasePicker />;

  const user = await getCurrentPublicUser();

  const data: SetupCase = {
    slug: mootCase.slug,
    title: mootCase.title,
    shortTitle: mootCase.shortTitle,
    citation: mootCase.citation,
    year: mootCase.year,
    court: mootCase.court,
    primaryCategory: mootCase.primaryCategory,
    difficulty: mootCase.difficulty,
    issues: mootCase.issues.map((i) => ({ id: i.id, text: i.text })),
    provisions: mootCase.provisions.map((p) => ({ label: p.label, note: p.note })),
    roles: mootCase.roles,
    estimatedMinutes: mootCase.estimatedMinutes,
    hideJudgmentByDefault: mootCase.hideJudgmentByDefault,
    verified: mootCase.verification.status === "verified",
  };

  return (
    <PracticeSetup
      data={data}
      signedIn={Boolean(user)}
      defaults={{
        difficulty: user?.preferences.defaultDifficulty ?? mootCase.difficulty,
        aiRole: user?.preferences.defaultAiRole ?? "opposing-counsel",
        mode: user?.preferences.defaultMode ?? "text",
        hideJudgment:
          user?.preferences.hideJudgmentWhilePractising ?? mootCase.hideJudgmentByDefault,
      }}
    />
  );
}
