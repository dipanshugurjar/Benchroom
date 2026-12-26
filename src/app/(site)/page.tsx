import type { Metadata } from "next";
import Link from "next/link";
import { HeroPreview } from "@/components/home/HeroPreview";
import { Badge, ButtonLink, Card, Eyebrow, SectionHeading } from "@/components/ui/primitives";
import { Reveal } from "@/components/ui/Reveal";
import { Parallax } from "@/components/ui/Parallax";
import {
  IconArrowRight,
  IconChart,
  IconCheck,
  IconGavel,
  IconScales,
  IconShield,
} from "@/components/ui/Icons";
import { CASES } from "@/lib/cases";
import { CASE_CATEGORIES, SCORING_CRITERIA } from "@/lib/types";

export const metadata: Metadata = {
  title: "Benchroom — Your courtroom. Your arguments.",
  description:
    "Practice Indian law against an intelligent AI courtroom opponent. Argue landmark judgments, sharpen your advocacy, and receive a criterion-by-criterion scorecard.",
};

const FEATURES = [
  {
    Icon: IconScales,
    title: "Real Indian Cases",
    body: "A library of landmark Supreme Court of India judgments, transcribed from sources that were actually retrieved and checked. Nothing is invented.",
  },
  {
    Icon: IconGavel,
    title: "Live AI Arguments",
    body: "Argue in text or by voice against an AI opponent, judge or full bench that questions your reasoning, tests your authorities and adapts to your level.",
  },
  {
    Icon: IconChart,
    title: "Advocacy Scorecards",
    body: "Every session ends with a score out of 100 across eight criteria, each supported by quotations from your own transcript.",
  },
] as const;

const STEPS = [
  {
    title: "Choose a case",
    body: "Browse landmark judgments by area of law, difficulty and year. Open the case file and read the material facts, issues and provisions.",
  },
  {
    title: "Select your side",
    body: "Take the petitioner, respondent, prosecution or defence. Only the roles that make sense for that dispute are offered.",
  },
  {
    title: "Argue with AI",
    body: "Enter the courtroom. Speak or type. The AI challenges weak reasoning, asks for authority and remembers what you said earlier.",
  },
  {
    title: "Receive your score",
    body: "Get a scorecard out of 100 with your strongest argument, your weakest, missed issues and concrete ways to improve.",
  },
] as const;

export default function HomePage() {
  const facts = [
    { value: String(CASES.length), label: "landmark judgments" },
    { value: String(CASE_CATEGORIES.length), label: "practice areas" },
    { value: String(SCORING_CRITERIA.length), label: "scoring criteria" },
  ];

  return (
    <>
      {/* Hero ---------------------------------------------------------- */}
      <section className="relative overflow-hidden">
        <div aria-hidden="true" className="pointer-events-none absolute inset-0">
          <div className="hero-glow animate-drift -left-28 -top-32 size-[28rem]" />
          <div
            className="hero-glow animate-float-slow -right-24 top-8 size-[22rem]"
            style={{ opacity: 0.45 }}
          />
        </div>
        <div className="relative mx-auto w-full max-w-6xl px-4 pb-16 pt-14 sm:px-6 sm:pb-24 sm:pt-20">
          <div className="grid grid-cols-1 items-center gap-12 lg:grid-cols-[1.02fr_1fr] lg:gap-16">
            <div className="animate-rise flex flex-col items-start gap-6">
              <Badge tone="accent">
                <span className="size-1.5 rounded-full bg-[var(--accent)]" />
                Built for Indian law
              </Badge>

              <h1 className="text-balance text-[2.5rem] font-semibold leading-[1.06] tracking-[-0.035em] text-primary sm:text-[3.3rem] lg:text-[3.7rem]">
                Your courtroom.
                <br />
                <span className="ink-gradient">Your arguments.</span>
              </h1>

              <p className="max-w-xl text-pretty text-[1.02rem] leading-relaxed text-secondary">
                Practice Indian law with an intelligent AI courtroom opponent. Argue real cases,
                sharpen your advocacy, and track your performance.
              </p>

              <div className="flex flex-wrap items-center gap-3">
                <ButtonLink href="/practice" size="lg">
                  Start Mooting
                  <IconArrowRight className="size-[18px]" />
                </ButtonLink>
                <ButtonLink href="/live" variant="secondary" size="lg">
                  <IconScales className="size-[18px]" />
                  Live 1v1
                </ButtonLink>
                <ButtonLink href="/cases" variant="secondary" size="lg">
                  Explore Cases
                </ButtonLink>
              </div>

              <dl className="mt-2 flex flex-wrap gap-x-8 gap-y-3">
                {facts.map((fact) => (
                  <div key={fact.label} className="flex items-baseline gap-2">
                    <dt className="sr-only">{fact.label}</dt>
                    <dd className="flex items-baseline gap-2">
                      <span className="text-[1.35rem] font-semibold tracking-[-0.03em] text-primary">
                        {fact.value}
                      </span>
                      <span className="text-[0.82rem] text-tertiary">{fact.label}</span>
                    </dd>
                  </div>
                ))}
              </dl>
            </div>

            <div className="animate-rise lg:pl-2">
              <Parallax speed={34}>
                <HeroPreview />
              </Parallax>
            </div>
          </div>
        </div>
      </section>

      {/* Feature cards ------------------------------------------------- */}
      <section aria-labelledby="features-heading" className="mx-auto w-full max-w-6xl px-4 sm:px-6">
        <h2 id="features-heading" className="sr-only">
          What Benchroom gives you
        </h2>
        <div className="grid gap-4 sm:grid-cols-3">
          {FEATURES.map(({ Icon, title, body }, index) => (
            <Reveal key={title} variant="up" delay={index * 110} repeat className="h-full">
              <Card interactive className="flex h-full flex-col gap-4">
                <span className="linger-pop icon-tile grid size-10 place-items-center rounded-xl">
                  <Icon className="size-[19px]" />
                </span>
                <div className="flex flex-col gap-2">
                  <h3 className="text-[1.02rem] font-semibold tracking-[-0.02em] text-primary">
                    {title}
                  </h3>
                  <p className="text-pretty text-[0.875rem] leading-relaxed text-secondary">
                    {body}
                  </p>
                </div>
              </Card>
            </Reveal>
          ))}
        </div>
      </section>

      {/* How it works -------------------------------------------------- */}
      <section className="mx-auto w-full max-w-6xl px-4 py-16 sm:px-6 sm:py-24">
        <Reveal variant="up" repeat>
          <SectionHeading
            eyebrow="How it works"
            title="Four steps from case file to scorecard."
            description="Benchroom is built around a single loop: read the law, argue it out, and find out exactly where your reasoning holds."
          />
        </Reveal>

        <ol className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {STEPS.map((step, index) => (
            <li key={step.title} className="h-full">
              <Reveal variant="up" delay={index * 90} repeat className="h-full">
                <Card interactive inset={false} className="flex h-full flex-col gap-3 p-5">
                  <span className="text-[0.72rem] font-semibold tabular-nums tracking-[0.16em] text-tertiary">
                    {String(index + 1).padStart(2, "0")}
                  </span>
                  <h3 className="text-[0.98rem] font-semibold tracking-[-0.02em] text-primary">
                    {step.title}
                  </h3>
                  <p className="text-pretty text-[0.85rem] leading-relaxed text-secondary">
                    {step.body}
                  </p>
                </Card>
              </Reveal>
            </li>
          ))}
        </ol>
      </section>

      {/* Accuracy and privacy ----------------------------------------- */}
      <section className="mx-auto w-full max-w-6xl px-4 pb-16 sm:px-6 sm:pb-24">
        <Reveal variant="up" repeat>
          <Card strong className="spotlight grid gap-8 sm:grid-cols-2">
          <div className="flex flex-col gap-3">
            <span className="inline-flex items-center gap-2 text-tertiary">
              <IconShield className="size-4" />
              <span className="text-[0.72rem] font-semibold uppercase tracking-[0.16em]">
                Verified material
              </span>
            </span>
            <h3 className="text-[1.05rem] font-semibold tracking-[-0.02em] text-primary">
              No invented citations
            </h3>
            <ul className="flex flex-col gap-2 text-[0.85rem] leading-relaxed text-secondary">
              <li className="flex gap-2">
                <IconCheck className="mt-0.5 size-4 shrink-0 text-[var(--accent)]" />
                Every case lists the sources it was built from, and unverified content is labelled
                and excluded from scored sessions.
              </li>
              <li className="flex gap-2">
                <IconCheck className="mt-0.5 size-4 shrink-0 text-[var(--accent)]" />
                The AI grounds its claims in retrieved case material and tells you when it cannot
                verify an authority.
              </li>
            </ul>
          </div>

          <div className="flex flex-col gap-3">
            <span className="inline-flex items-center gap-2 text-tertiary">
              <IconGavel className="size-4" />
              <span className="text-[0.72rem] font-semibold uppercase tracking-[0.16em]">
                Your practice, your data
              </span>
            </span>
            <h3 className="text-[1.05rem] font-semibold tracking-[-0.02em] text-primary">
              Nothing is recorded by default
            </h3>
            <ul className="flex flex-col gap-2 text-[0.85rem] leading-relaxed text-secondary">
              <li className="flex gap-2">
                <IconCheck className="mt-0.5 size-4 shrink-0 text-[var(--accent)]" />
                Microphone and camera streams are processed in your browser. Audio and video are
                never stored unless you explicitly consent.
              </li>
              <li className="flex gap-2">
                <IconCheck className="mt-0.5 size-4 shrink-0 text-[var(--accent)]" />
                You can delete your session history or your entire account at any time from your
                account settings.
              </li>
            </ul>
          </div>
          </Card>
        </Reveal>

        <p className="mt-4 text-center text-[0.78rem] leading-relaxed text-tertiary">
          Scores are practice feedback produced by an AI evaluation of your transcript. They are not
          official competition results and carry no legal weight.
        </p>
      </section>

      {/* Closing call to action --------------------------------------- */}
      <section className="mx-auto w-full max-w-6xl px-4 pb-20 sm:px-6 sm:pb-28">
        <Reveal variant="scale" repeat>
          <Card strong className="spotlight flex flex-col items-center gap-5 px-6 py-12 text-center sm:px-10">
          <Eyebrow>Practice the art of argument</Eyebrow>
          <h2 className="max-w-xl text-balance text-[1.6rem] font-semibold leading-[1.15] tracking-[-0.03em] text-primary sm:text-[2rem]">
            Take your seat at the bench.
          </h2>
          <p className="max-w-md text-pretty text-[0.92rem] leading-relaxed text-secondary">
            Pick a case, choose your side, and start arguing. No account needed to try your first
            session.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3">
            <ButtonLink href="/practice" size="lg">
              Start Mooting
              <IconArrowRight className="size-[18px]" />
            </ButtonLink>
            <ButtonLink href="/cases" variant="secondary" size="lg">
              Browse the library
            </ButtonLink>
          </div>
          <p className="text-[0.78rem] text-tertiary">
            Already practising?{" "}
            <Link
              href="/signin"
              className="font-medium text-secondary underline decoration-[var(--hairline-strong)] underline-offset-4 transition-colors hover:text-primary"
            >
              Sign in
            </Link>{" "}
            to keep your history.
          </p>
          </Card>
        </Reveal>
      </section>
    </>
  );
}
