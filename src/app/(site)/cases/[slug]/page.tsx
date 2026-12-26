import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CASES, getCase } from "@/lib/cases";
import {
  DERIVED_CONTENT_NOTICE,
  ROLE_LABELS,
  SOURCE_NOTICE,
  type PracticeRole,
} from "@/lib/types";
import {
  Badge,
  ButtonLink,
  Card,
  Eyebrow,
  InfoRow,
  Notice,
} from "@/components/ui/primitives";
import {
  IconArrowRight,
  IconCheck,
  IconClock,
  IconDoc,
  IconGavel,
  IconScales,
} from "@/components/ui/Icons";
import { CaseActions } from "@/components/library/CaseActions";
import { JudgmentPanel } from "@/components/library/JudgmentPanel";
import { Reveal } from "@/components/ui/Reveal";
import { difficultyTone, formatDate, formatDurationWords, pluralise } from "@/lib/utils";
import { getCurrentPublicUser } from "@/lib/auth/session";

export const dynamicParams = false;

export function generateStaticParams() {
  return CASES.map((c) => ({ slug: c.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const mootCase = getCase(slug);
  if (!mootCase) return { title: "Case not found" };
  return {
    title: mootCase.shortTitle,
    description: mootCase.summary,
  };
}

function Section({
  id,
  title,
  hint,
  children,
}: {
  id: string;
  title: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <Reveal as="section" aria-labelledby={id} variant="up" className="flex flex-col gap-3">
      <div className="flex flex-col gap-1">
        <h2
          id={id}
          className="text-[1.15rem] font-semibold tracking-[-0.025em] text-primary"
        >
          {title}
        </h2>
        {hint ? <p className="text-[0.8rem] text-tertiary">{hint}</p> : null}
      </div>
      {children}
    </Reveal>
  );
}

export default async function CaseDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const mootCase = getCase(slug);
  if (!mootCase) notFound();

  const user = await getCurrentPublicUser();
  const defaultHidden = user
    ? user.preferences.hideJudgmentWhilePractising
    : mootCase.hideJudgmentByDefault;

  const practiceHref = `/practice?case=${mootCase.slug}`;

  return (
    <article className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6 sm:py-12">
      <nav aria-label="Breadcrumb" className="text-[0.8rem]">
        <Link
          href="/cases"
          className="text-tertiary transition-colors hover:text-secondary"
        >
          Case Library
        </Link>
        <span className="mx-2 text-tertiary">/</span>
        <span className="text-secondary">{mootCase.shortTitle}</span>
      </nav>

      <Reveal as="header" variant="up" className="mt-6 flex flex-col gap-4">
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone="accent">
            <IconScales className="size-3.5" />
            {mootCase.primaryCategory}
          </Badge>
          <Badge tone={difficultyTone(mootCase.difficulty)}>{mootCase.difficulty}</Badge>
          {mootCase.verification.status === "verified" ? (
            <span className="inline-flex items-center gap-1.5 text-[0.75rem] text-tertiary">
              <IconCheck className="size-3.5 text-[var(--accent)]" />
              Sources checked {formatDate(mootCase.verification.checkedOn)}
            </span>
          ) : (
            <Badge tone="caution">Unverified — excluded from scored sessions</Badge>
          )}
        </div>

        <h1 className="text-balance text-[1.75rem] font-semibold leading-[1.15] tracking-[-0.035em] text-primary sm:text-[2.25rem]">
          {mootCase.title}
        </h1>

        <p className="text-[0.85rem] text-tertiary">
          {mootCase.citation} · {mootCase.court}
        </p>

        <p className="max-w-3xl text-pretty text-[1rem] leading-relaxed text-secondary">
          {mootCase.summary}
        </p>
      </Reveal>

      <Reveal variant="up" delay={80} className="mt-7">
        <CaseActions
          slug={mootCase.slug}
          shortTitle={mootCase.shortTitle}
          practiceHref={practiceHref}
        />
      </Reveal>

      <div className="mt-10 grid gap-10 lg:grid-cols-[minmax(0,1fr)_19rem] lg:gap-12">
        <div className="flex min-w-0 flex-col gap-10">
          {/* Background */}
          <Section id="background" title="Case background">
            <div className="flex flex-col gap-4">
              {mootCase.proceduralPosture ? (
                <p className="text-[0.9rem] leading-relaxed text-secondary">
                  {mootCase.proceduralPosture}
                </p>
              ) : null}
              <dl className="grid gap-4 sm:grid-cols-2">
                <InfoRow label="Court">{mootCase.court}</InfoRow>
                <InfoRow label="Judgment dated">
                  {mootCase.judgmentDate ? formatDate(mootCase.judgmentDate) : String(mootCase.year)}
                </InfoRow>
                {mootCase.bench ? (
                  <InfoRow label="Bench">
                    {pluralise(mootCase.bench.strength, "judge")}
                    {mootCase.bench.presiding ? ` · presided by ${mootCase.bench.presiding}` : ""}
                  </InfoRow>
                ) : null}
                <InfoRow label="Areas of law">{mootCase.categories.join(", ")}</InfoRow>
              </dl>
              {mootCase.bench?.judges.length ? (
                <div className="rounded-xl bg-[var(--surface-sunken)] px-4 py-3.5">
                  <p className="text-[0.72rem] font-medium uppercase tracking-[0.13em] text-tertiary">
                    Bench
                  </p>
                  <p className="mt-1.5 text-[0.85rem] leading-relaxed text-secondary">
                    {mootCase.bench.judges.join(" · ")}
                  </p>
                </div>
              ) : null}
            </div>
          </Section>

          {/* Material facts */}
          <Section id="facts" title="Material facts">
            <ul className="flex flex-col gap-2.5">
              {mootCase.materialFacts.map((fact, index) => (
                <li key={index} className="flex gap-3 text-[0.9rem] leading-relaxed text-secondary">
                  <span className="mt-[0.55rem] size-1.5 shrink-0 rounded-full bg-[var(--hairline-strong)]" />
                  {fact}
                </li>
              ))}
            </ul>
          </Section>

          {/* Parties */}
          <Section id="parties" title="Parties involved">
            <div className="grid gap-4 sm:grid-cols-2">
              <Card className="flex flex-col gap-1.5">
                <span className="text-[0.72rem] font-medium uppercase tracking-[0.13em] text-tertiary">
                  Petitioner / Appellant
                </span>
                <span className="text-[0.9rem] leading-relaxed text-primary">
                  {mootCase.parties.petitioner}
                </span>
              </Card>
              <Card className="flex flex-col gap-1.5">
                <span className="text-[0.72rem] font-medium uppercase tracking-[0.13em] text-tertiary">
                  Respondent
                </span>
                <span className="text-[0.9rem] leading-relaxed text-primary">
                  {mootCase.parties.respondent}
                </span>
              </Card>
            </div>
          </Section>

          {/* Issues */}
          <Section
            id="issues"
            title="Issues before the court"
            hint="These are the questions the court was asked to decide. A session is scored against them."
          >
            <ol className="flex flex-col gap-3">
              {mootCase.issues.map((issue, index) => (
                <li key={issue.id}>
                  <Card className="flex flex-col gap-3">
                    <div className="flex gap-3">
                      <span className="text-[0.8rem] font-semibold tabular-nums text-tertiary">
                        {String(index + 1).padStart(2, "0")}
                      </span>
                      <p className="text-[0.92rem] leading-relaxed text-primary">{issue.text}</p>
                    </div>
                    {issue.provisions.length ? (
                      <div className="flex flex-wrap gap-1.5 pl-7">
                        {issue.provisions.map((provision) => (
                          <Badge key={provision}>{provision}</Badge>
                        ))}
                      </div>
                    ) : null}
                  </Card>
                </li>
              ))}
            </ol>
          </Section>

          {/* Provisions */}
          <Section
            id="provisions"
            title="Constitutional provisions and statutes"
            hint="The provisions the court worked with in this dispute."
          >
            <ul className="flex flex-col divide-y divide-[var(--hairline)]">
              {mootCase.provisions.map((provision) => (
                <li key={provision.label} className="flex flex-col gap-1 py-3 first:pt-0">
                  <span className="text-[0.9rem] font-medium text-primary">{provision.label}</span>
                  <span className="text-[0.83rem] leading-relaxed text-secondary">
                    {provision.note}
                  </span>
                </li>
              ))}
            </ul>
          </Section>

          {/* Arguments */}
          <Section
            id="arguments"
            title="Arguments from both sides"
            hint="Practice framing, not the reported submissions of counsel."
          >
            <Notice tone="neutral" icon={<IconDoc className="size-4" />} className="mb-4">
              {DERIVED_CONTENT_NOTICE}
            </Notice>
            <div className="grid gap-4 sm:grid-cols-2">
              <Card className="flex flex-col gap-3">
                <span className="text-[0.72rem] font-semibold uppercase tracking-[0.13em] text-tertiary">
                  For the petitioner
                </span>
                <ul className="flex flex-col gap-2.5">
                  {mootCase.argumentFraming.petitioner.map((point, index) => (
                    <li
                      key={index}
                      className="flex gap-2.5 text-[0.86rem] leading-relaxed text-secondary"
                    >
                      <IconArrowRight className="mt-0.5 size-4 shrink-0 text-[var(--hairline-strong)]" />
                      {point}
                    </li>
                  ))}
                </ul>
              </Card>
              <Card className="flex flex-col gap-3">
                <span className="text-[0.72rem] font-semibold uppercase tracking-[0.13em] text-tertiary">
                  For the respondent
                </span>
                <ul className="flex flex-col gap-2.5">
                  {mootCase.argumentFraming.respondent.map((point, index) => (
                    <li
                      key={index}
                      className="flex gap-2.5 text-[0.86rem] leading-relaxed text-secondary"
                    >
                      <IconArrowRight className="mt-0.5 size-4 shrink-0 text-[var(--hairline-strong)]" />
                      {point}
                    </li>
                  ))}
                </ul>
              </Card>
            </div>
          </Section>

          {/* Judgment */}
          <Reveal as="section" aria-label="Judgment and reasoning" variant="up">
            <JudgmentPanel
              holding={mootCase.holding}
              reasoning={mootCase.reasoning}
              outcome={mootCase.outcome}
              significance={mootCase.significance}
              defaultHidden={defaultHidden}
            />
          </Reveal>

          {/* Sources */}
          <Section
            id="sources"
            title="Sources"
            hint="Every legal claim on this page traces to one of these."
          >
            <ul className="flex flex-col gap-2">
              {mootCase.sources.map((source) => (
                <li key={source.url}>
                  <a
                    href={source.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="glass-subtle flex items-center gap-3 rounded-xl px-4 py-3 transition-colors hover:bg-[var(--surface-sunken)]"
                  >
                    <IconDoc className="size-4 shrink-0 text-tertiary" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[0.88rem] font-medium text-primary">
                        {source.label}
                      </span>
                      <span className="block truncate text-[0.75rem] text-tertiary">
                        {source.url}
                      </span>
                    </span>
                    <Badge>{source.kind}</Badge>
                  </a>
                </li>
              ))}
            </ul>
            {mootCase.verification.notes ? (
              <Notice tone="neutral" className="mt-3">
                {mootCase.verification.notes}
              </Notice>
            ) : null}
            <p className="text-[0.78rem] leading-relaxed text-tertiary">{SOURCE_NOTICE}</p>
          </Section>
        </div>

        {/* Aside */}
        <Reveal
          as="aside"
          variant="up"
          delay={120}
          className="flex flex-col gap-5 self-start lg:sticky lg:top-24"
        >
          <Card className="flex flex-col gap-4">
            <Eyebrow>At a glance</Eyebrow>
            <dl className="flex flex-col gap-3.5">
              <InfoRow label="Judgment year">{mootCase.year}</InfoRow>
              <InfoRow label="Court">{mootCase.court}</InfoRow>
              <InfoRow label="Difficulty">{mootCase.difficulty}</InfoRow>
              <InfoRow label="Estimated practice">
                <span className="inline-flex items-center gap-1.5">
                  <IconClock className="size-3.5 text-tertiary" />
                  {formatDurationWords(mootCase.estimatedMinutes * 60)}
                </span>
              </InfoRow>
              <InfoRow label="Parties">
                {mootCase.parties.petitioner.split(" (")[0]} v.{" "}
                {mootCase.parties.respondent.split(" (")[0]}
              </InfoRow>
            </dl>
          </Card>

          <Card className="flex flex-col gap-4">
            <Eyebrow>Practice options</Eyebrow>
            <div className="flex flex-col gap-1.5">
              <span className="text-[0.8rem] text-secondary">
                Roles available for this case
              </span>
              <p className="text-[0.85rem] leading-relaxed text-primary">
                {mootCase.roles.map((role: PracticeRole) => ROLE_LABELS[role]).join(", ")}
              </p>
            </div>
            <p className="text-[0.8rem] leading-relaxed text-tertiary">
              {defaultHidden
                ? "The judgment is hidden by default during your session, so you argue from the facts and issues."
                : "The judgment will be visible during your session. You can hide it in the setup step."}
            </p>
            <ButtonLink href={practiceHref} className="w-full">
              <IconGavel className="size-[18px]" />
              Enter courtroom setup
            </ButtonLink>
          </Card>
        </Reveal>
      </div>
    </article>
  );
}
