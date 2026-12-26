import type { Metadata } from "next";
import Link from "next/link";
import { ButtonLink, Card, Eyebrow, Notice, SectionHeading } from "@/components/ui/primitives";
import { Reveal } from "@/components/ui/Reveal";
import { IconCheck, IconGavel, IconShield } from "@/components/ui/Icons";
import { SCORECARD_DISCLAIMER, SOURCE_NOTICE } from "@/lib/types";

export const metadata: Metadata = {
  title: "Privacy and recording",
  description:
    "How Benchroom handles your microphone, camera, transcripts and account data, and the controls you have over all of it.",
};

function Block({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <Reveal as="section" variant="up" className="flex flex-col gap-3">
      <h2 className="text-[1.1rem] font-semibold tracking-[-0.02em] text-primary">{title}</h2>
      <div className="flex flex-col gap-3 text-[0.92rem] leading-relaxed text-secondary">
        {children}
      </div>
    </Reveal>
  );
}

export default function PrivacyPage() {
  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-10 sm:px-6 sm:py-14">
      <Reveal as="header" variant="up" className="flex flex-col gap-3">
        <Eyebrow>Privacy</Eyebrow>
        <h1 className="text-balance text-[1.8rem] font-semibold leading-[1.14] tracking-[-0.035em] text-primary sm:text-[2.1rem]">
          Privacy and recording
        </h1>
        <p className="text-[0.98rem] leading-relaxed text-secondary">
          Benchroom is built so that you can practise freely. Nothing about your voice or your
          appearance is recorded, profiled or stored by default.
        </p>
      </Reveal>

      <Reveal variant="up" delay={80}>
        <Notice tone="neutral" icon={<IconShield className="size-4" />} className="mt-8">
          The plain summary: your microphone and camera are processed inside your browser. Only the
          text transcript of a session is kept, and only for your own account.
        </Notice>
      </Reveal>

      <div className="mt-10 flex flex-col gap-10">
        <Block title="Microphone audio">
          <p>
            When you practise in a voice mode, your speech is transcribed on your device using your
            browser&apos;s built-in speech recognition. The audio itself is not uploaded to
            Benchroom&apos;s servers and is not retained. Only the resulting text is sent, so the AI
            can respond and the session can be scored.
          </p>
          <p>
            If your browser does not support on-device speech recognition, voice modes are disabled
            and text chat remains available.
          </p>
        </Block>

        <Block title="Camera video">
          <p>
            Camera practice is always optional. When you enable it, the video is shown to you as a
            local self-view and is never transmitted. Benchroom does not run facial analysis and
            does not infer personality, honesty, emotion or competence from how you look.
          </p>
          <p>
            Presentation feedback, where it appears, is limited to measurable properties of your
            speech — pace, pauses, filler words — and to whether you looked away from the camera.
            Where Benchroom cannot measure a behaviour, it reports it as unavailable rather than
            estimating it.
          </p>
        </Block>

        <Block title="What is stored">
          <ul className="flex flex-col gap-2">
            {[
              "Your account details: name, email address and a securely hashed password.",
              "Your session transcript, notes and scorecard, so you can review your practice.",
              "Your preferences and bookmarked cases.",
            ].map((item) => (
              <li key={item} className="flex gap-2">
                <IconCheck className="mt-1 size-4 shrink-0 text-[var(--accent)]" />
                {item}
              </li>
            ))}
          </ul>
          <p>
            Sessions you practise without signing in are never stored on the server: they live only
            in your browser tab and are gone when it closes.
          </p>
        </Block>

        <Block title="What is never stored">
          <ul className="flex flex-col gap-2">
            {[
              "Microphone audio and camera video, unless you explicitly consent to recording and the deployment supports it.",
              "Any inference about your personality, character or ability from your voice or appearance.",
            ].map((item) => (
              <li key={item} className="flex gap-2">
                <IconCheck className="mt-1 size-4 shrink-0 text-[var(--accent)]" />
                {item}
              </li>
            ))}
          </ul>
        </Block>

        <Block title="AI processing">
          <p>
            Generating the AI&apos;s replies and scoring your session requires sending your
            transcript to the AI provider configured for this deployment. Whether that provider is
            live or running in Benchroom&apos;s labelled demo mode is shown on every session, and
            seats are never passed off as a live model.
          </p>
        </Block>

        <Block title="Your controls">
          <p>
            You can clear your entire practice history without touching your account, or delete your
            account and everything in it, at any time. You can also download a complete copy of
            everything Benchroom holds for you.
          </p>
          <div className="flex flex-wrap gap-3 pt-1">
            <ButtonLink href="/account" size="md">
              <IconGavel className="size-4" />
              Manage your data
            </ButtonLink>
            <ButtonLink href="/cases" variant="secondary" size="md">
              Back to the library
            </ButtonLink>
          </div>
        </Block>

        <Reveal variant="scale">
        <Card className="flex flex-col gap-3">
          <SectionHeading title="A note on scoring and legal content" />
          <p className="text-[0.88rem] leading-relaxed text-secondary">{SCORECARD_DISCLAIMER}</p>
          <p className="text-[0.82rem] leading-relaxed text-tertiary">{SOURCE_NOTICE}</p>
          <p className="text-[0.82rem] leading-relaxed text-tertiary">
            Benchroom is a practice tool. It is not a source of legal advice. Always verify a
            provision, judgment or citation against the primary source before relying on it — the{" "}
            <Link
              href="/cases"
              className="underline decoration-[var(--hairline-strong)] underline-offset-4"
            >
              case library
            </Link>{" "}
            lists a source for every case.
          </p>
        </Card>
        </Reveal>
      </div>
    </div>
  );
}
