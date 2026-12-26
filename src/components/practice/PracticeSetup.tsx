"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Badge,
  Button,
  Card,
  Divider,
  Eyebrow,
  Notice,
  SectionHeading,
} from "@/components/ui/primitives";
import { ChoiceGroup, Switch, type ChoiceOption } from "@/components/ui/form";
import { Reveal } from "@/components/ui/Reveal";
import {
  IconCamera,
  IconGavel,
  IconMic,
  IconShield,
  IconSparkle,
  IconTranscript,
} from "@/components/ui/Icons";
import {
  AI_ROLE_LABELS,
  MODE_LABELS,
  ROLE_LABELS,
  type AiRole,
  type CaseCategory,
  type Difficulty,
  type PracticeMode,
  type PracticeRole,
} from "@/lib/types";
import { ROLE_DESCRIPTIONS } from "@/lib/ai/demo-engine";
import { difficultyTone } from "@/lib/utils";

export interface SetupCase {
  slug: string;
  title: string;
  shortTitle: string;
  citation: string;
  year: number;
  court: string;
  primaryCategory: CaseCategory;
  difficulty: Difficulty;
  issues: { id: string; text: string }[];
  provisions: { label: string; note: string }[];
  roles: PracticeRole[];
  estimatedMinutes: number;
  hideJudgmentByDefault: boolean;
  verified: boolean;
}

export interface SetupDefaults {
  difficulty: Difficulty;
  aiRole: AiRole;
  mode: PracticeMode;
  hideJudgment: boolean;
}

const AI_ROLE_DESCRIPTIONS: Record<AiRole, string> = {
  "opposing-counsel":
    "A senior counsel on the other side who puts the counter-case and presses you on authority.",
  "presiding-judge":
    "A single judge who tests each proposition and asks which provision applies.",
  "judicial-bench": "A bench that questions you from more than one direction.",
  "full-courtroom": "Bench and opposing counsel together, in a single running exchange.",
};

const DURATIONS: { value: number; label: string; meta: string }[] = [
  { value: 5, label: "5 minutes", meta: "Short" },
  { value: 10, label: "10 minutes", meta: "Standard" },
  { value: 15, label: "15 minutes", meta: "Extended" },
  { value: 30, label: "30 minutes", meta: "Full" },
  { value: 0, label: "Unlimited", meta: "Open" },
];

type SpeechWindow = Window & {
  SpeechRecognition?: unknown;
  webkitSpeechRecognition?: unknown;
};

export function PracticeSetup({
  data,
  defaults,
  signedIn,
}: {
  data: SetupCase;
  defaults: SetupDefaults;
  signedIn: boolean;
}) {
  const router = useRouter();

  const [userRole, setUserRole] = useState<PracticeRole>(data.roles[0]);
  const [aiRole, setAiRole] = useState<AiRole>(defaults.aiRole);
  const [difficulty, setDifficulty] = useState<Difficulty>(defaults.difficulty);
  const [mode, setMode] = useState<PracticeMode>(defaults.mode);
  const [durationMinutes, setDurationMinutes] = useState<number>(10);
  const [hideJudgment, setHideJudgment] = useState(defaults.hideJudgment);
  const [cameraEnabled, setCameraEnabled] = useState(false);
  const [recordingConsent, setRecordingConsent] = useState(false);

  const [voiceSupported, setVoiceSupported] = useState(true);
  const [cameraSupported, setCameraSupported] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const w = window as SpeechWindow;
    setVoiceSupported(Boolean(w.SpeechRecognition || w.webkitSpeechRecognition));
    setCameraSupported(Boolean(navigator.mediaDevices?.getUserMedia));
  }, []);

  // If the browser cannot recognise speech, fall back to text.
  useEffect(() => {
    if (!voiceSupported && mode !== "text") setMode("text");
  }, [voiceSupported, mode]);

  const roleOptions = useMemo<ChoiceOption<PracticeRole>[]>(
    () =>
      data.roles.map((role) => ({
        value: role,
        label: ROLE_LABELS[role],
        description: ROLE_DESCRIPTIONS[role],
      })),
    [data.roles],
  );

  const aiRoleOptions = useMemo<ChoiceOption<AiRole>[]>(
    () =>
      (Object.keys(AI_ROLE_LABELS) as AiRole[]).map((role) => ({
        value: role,
        label: AI_ROLE_LABELS[role],
        description: AI_ROLE_DESCRIPTIONS[role],
      })),
    [],
  );

  const modeOptions = useMemo<ChoiceOption<PracticeMode>[]>(
    () => [
      {
        value: "text",
        label: MODE_LABELS.text,
        description: "Type your submissions. Quickest to start, and the transcript is exact.",
      },
      {
        value: "voice",
        label: MODE_LABELS.voice,
        description: voiceSupported
          ? "Speak your submissions. Benchroom transcribes you and replies aloud."
          : "Not available: this browser does not support speech recognition.",
        disabled: !voiceSupported,
      },
      {
        value: "voice-camera",
        label: MODE_LABELS["voice-camera"],
        description: cameraSupported
          ? "Live voice with an optional self-view for presentation practice."
          : "Not available: this browser does not expose a camera.",
        disabled: !voiceSupported || !cameraSupported,
      },
    ],
    [voiceSupported, cameraSupported],
  );

  const difficultyOptions = useMemo<ChoiceOption<Difficulty>[]>(
    () => [
      {
        value: "Beginner",
        label: "Beginner",
        description: "Direct questions, generous time, and the engine explains its objections.",
      },
      {
        value: "Intermediate",
        label: "Intermediate",
        description: "Follow-up questions and counterarguments on the central issues.",
      },
      {
        value: "Advanced",
        label: "Advanced",
        description: "Searching questions on authority, precedent and the limits of your case.",
      },
      {
        value: "Senior Counsel",
        label: "Senior Counsel",
        description: "Sustained pressure, interruptions and demands for precise legal support.",
      },
    ],
    [],
  );

  const durationOptions = useMemo<ChoiceOption<number>[]>(
    () => DURATIONS.map((d) => ({ value: d.value, label: d.label, meta: d.meta })),
    [],
  );

  async function enter() {
    setError(null);
    const config = {
      caseSlug: data.slug,
      userRole,
      aiRole,
      difficulty,
      hideJudgment,
      durationMinutes,
      mode,
      cameraEnabled: mode === "voice-camera" && cameraEnabled,
      recordingConsent: mode === "voice-camera" && recordingConsent,
    };

    if (signedIn) {
      setSubmitting(true);
      try {
        const res = await fetch("/api/sessions", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(config),
        });
        const payload = (await res.json().catch(() => null)) as
          | { session?: { id: string }; error?: string }
          | null;
        if (!res.ok || !payload?.session) {
          throw new Error(payload?.error ?? "The courtroom could not be opened. Please try again.");
        }
        router.push(`/courtroom?session=${payload.session.id}`);
      } catch (err) {
        setError(err instanceof Error ? err.message : "The courtroom could not be opened.");
        setSubmitting(false);
      }
      return;
    }

    const params = new URLSearchParams({
      case: data.slug,
      role: userRole,
      ai: aiRole,
      difficulty,
      mode,
      duration: String(durationMinutes),
      hide: hideJudgment ? "1" : "0",
      camera: config.cameraEnabled ? "1" : "0",
    });
    router.push(`/courtroom?${params.toString()}`);
  }

  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-10 sm:px-6 sm:py-14">
      <nav aria-label="Breadcrumb" className="text-[0.8rem]">
        <Link href="/practice" className="text-tertiary transition-colors hover:text-secondary">
          Practice
        </Link>
        <span className="mx-2 text-tertiary">/</span>
        <span className="text-secondary">{data.shortTitle}</span>
      </nav>

      <Reveal as="header" variant="up" className="mt-6 flex flex-col gap-3">
        <Eyebrow>Courtroom setup</Eyebrow>
        <h1 className="text-balance text-[1.9rem] font-semibold leading-[1.12] tracking-[-0.035em] text-primary sm:text-[2.3rem]">
          {data.shortTitle}
        </h1>
        <div className="flex flex-wrap items-center gap-2">
          <Badge>{data.year}</Badge>
          <Badge tone="accent">{data.primaryCategory}</Badge>
          <Badge tone={difficultyTone(data.difficulty)}>{data.difficulty}</Badge>
        </div>
        <p className="text-[0.83rem] text-tertiary">
          {data.citation} · {data.court} ·{" "}
          <Link
            href={`/cases/${data.slug}`}
            className="font-medium text-secondary underline decoration-[var(--hairline-strong)] underline-offset-4 transition-colors hover:text-primary"
          >
            Review the case file
          </Link>
        </p>
      </Reveal>

      <div className="mt-10 flex flex-col gap-10">
        <Reveal as="section" variant="up" className="flex flex-col gap-4">
          <SectionHeading
            title="Choose your role"
            description="Only the roles that arise on the facts of this case are offered."
          />
          <ChoiceGroup
            name="user-role"
            legend="Your role"
            options={roleOptions}
            value={userRole}
            onChange={setUserRole}
          />
        </Reveal>

        <Divider />

        <Reveal as="section" variant="up" className="flex flex-col gap-4">
          <SectionHeading
            title="Choose the AI role"
            description="This sets who you are arguing against, and how the questions are framed."
          />
          <ChoiceGroup
            name="ai-role"
            legend="AI role"
            options={aiRoleOptions}
            value={aiRole}
            onChange={setAiRole}
          />
        </Reveal>

        <Divider />

        <Reveal as="section" variant="up" className="flex flex-col gap-4">
          <SectionHeading
            title="Choose difficulty"
            description="Difficulty changes the complexity of the questions, objections and counterarguments."
          />
          <ChoiceGroup
            name="difficulty"
            legend="Difficulty"
            options={difficultyOptions}
            value={difficulty}
            onChange={setDifficulty}
          />
        </Reveal>

        <Divider />

        <Reveal as="section" variant="up" className="flex flex-col gap-4">
          <SectionHeading
            title="Choose practice mode"
            description="You can always type instead of speaking, whatever you choose here."
          />
          <ChoiceGroup
            name="mode"
            legend="Practice mode"
            options={modeOptions}
            value={mode}
            onChange={setMode}
          />
          {!voiceSupported ? (
            <Notice tone="caution" icon={<IconMic className="size-4" />}>
              This browser does not support the Web Speech API, so voice modes are unavailable.
              Text Chat works fully, and a Chromium-based browser or Safari will enable voice.
            </Notice>
          ) : null}
        </Reveal>

        <Divider />

        <Reveal as="section" variant="up" className="flex flex-col gap-4">
          <SectionHeading
            title="Choose duration"
            description="The timer runs in the courtroom and ends the session when it elapses."
          />
          <ChoiceGroup
            name="duration"
            legend="Session length"
            columns={3}
            options={durationOptions}
            value={durationMinutes}
            onChange={setDurationMinutes}
          />
        </Reveal>

        <Divider />

        <Reveal as="section" variant="up" className="flex flex-col gap-5">
          <SectionHeading title="Practice conditions" />
          <Switch
            id="hide-judgment"
            checked={hideJudgment}
            onChange={setHideJudgment}
            label="Hide the judgment while I practise"
            description="The decision and reasoning are withheld from the AI and from your notes, so you argue from the facts and issues. Recommended for scored practice."
          />
          {mode === "voice-camera" ? (
            <>
              <Switch
                id="camera-enabled"
                checked={cameraEnabled}
                onChange={setCameraEnabled}
                label="Enable camera on entry"
                description="The camera is off until you allow it. Video is processed in your browser and never leaves your device."
              />
              <Switch
                id="recording-consent"
                checked={recordingConsent}
                onChange={setRecordingConsent}
                label="Record this session's audio and video"
                description="Off by default. If you turn this on you are explicitly consenting to Benchroom storing the media from this session. You can delete it afterwards from your account."
              />
            </>
          ) : null}
        </Reveal>
      </div>

      {/* Summary and entry */}
      <Reveal variant="scale" className="mt-10">
        <Card strong className="flex flex-col gap-5">
          {error ? (
            <Notice tone="critical">{error}</Notice>
          ) : null}

          <div className="flex flex-col gap-3">
            <Eyebrow>Your session</Eyebrow>
            <p className="text-[0.95rem] leading-relaxed text-primary">
              You appear as <strong className="font-semibold">{ROLE_LABELS[userRole]}</strong> before{" "}
              <strong className="font-semibold">{AI_ROLE_LABELS[aiRole]}</strong> at{" "}
              <strong className="font-semibold">{difficulty}</strong> difficulty, in{" "}
              <strong className="font-semibold">{MODE_LABELS[mode]}</strong>, for{" "}
              <strong className="font-semibold">
                {durationMinutes === 0 ? "unlimited practice" : `${durationMinutes} minutes`}
              </strong>
              .
            </p>
            <ul className="flex flex-wrap gap-x-5 gap-y-2 text-[0.8rem] text-secondary">
              <li className="inline-flex items-center gap-2">
                {mode === "text" ? (
                  <IconTranscript className="size-4 text-tertiary" />
                ) : (
                  <IconMic className="size-4 text-tertiary" />
                )}
                {mode === "text" ? "Typed submissions" : "Spoken submissions with live transcript"}
              </li>
              {mode === "voice-camera" && cameraEnabled ? (
                <li className="inline-flex items-center gap-2">
                  <IconCamera className="size-4 text-tertiary" />
                  Optional camera self-view
                </li>
              ) : null}
              <li className="inline-flex items-center gap-2">
                {hideJudgment ? (
                  <IconShield className="size-4 text-tertiary" />
                ) : (
                  <IconSparkle className="size-4 text-tertiary" />
                )}
                {hideJudgment ? "Judgment hidden" : "Judgment visible"}
              </li>
            </ul>
          </div>

          {!signedIn ? (
            <Notice tone="neutral" icon={<IconShield className="size-4" />}>
              You are practising as a guest. This session works fully, but the transcript and
              scorecard stay in this browser and are not saved to an account.{" "}
              <Link
                href={`/signin?next=${encodeURIComponent(`/practice?case=${data.slug}`)}`}
                className="font-medium underline decoration-[var(--hairline-strong)] underline-offset-4"
              >
                Sign in
              </Link>{" "}
              to keep your history.
            </Notice>
          ) : null}

          <div className="flex flex-wrap items-center gap-3">
            <Button size="lg" onClick={enter} disabled={submitting}>
              <IconGavel className="size-[18px]" />
              {submitting ? "Opening the courtroom…" : "Enter Courtroom"}
            </Button>
            <Button variant="ghost" size="lg" onClick={() => router.push("/cases")}>
              Pick another case
            </Button>
          </div>
        </Card>
      </Reveal>
    </div>
  );
}
