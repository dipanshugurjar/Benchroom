"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Badge,
  Button,
  Divider,
  Eyebrow,
  Notice,
  Progress,
} from "@/components/ui/primitives";
import { TextArea, SegmentedControl, Select } from "@/components/ui/form";
import { Modal } from "@/components/ui/Modal";
import { Reveal } from "@/components/ui/Reveal";
import { Logo } from "@/components/brand/Logo";
import {
  IconCamera,
  IconCameraOff,
  IconCheck,
  IconClose,
  IconGavel,
  IconMic,
  IconMicOff,
  IconPause,
  IconPlay,
  IconShield,
  IconSparkle,
  IconStop,
  IconTranscript,
  IconVolume,
  IconVolumeOff,
} from "@/components/ui/Icons";
import { useApp } from "@/components/providers/AppProvider";
import { useCourtroomVoice, type UtteranceEvent } from "@/lib/hooks/useCourtroomVoice";
import { stashGuestResult } from "@/lib/session/handoff";
import { ConversationList } from "./ConversationList";
import { Waveform } from "./Waveform";
import {
  AI_ROLE_LABELS,
  MODE_LABELS,
  ROLE_LABELS,
  type AiRole,
  type Difficulty,
  type PracticeMode,
  type PracticeRole,
  type PresentationMetrics,
  type Turn,
} from "@/lib/types";
import { cn, countWords, formatClock, pluralise } from "@/lib/utils";

export interface CourtroomCase {
  slug: string;
  title: string;
  shortTitle: string;
  citation: string;
  year: number;
  court: string;
  primaryCategory: string;
  difficulty: Difficulty;
  issues: { id: string; text: string }[];
  provisions: { label: string; note: string }[];
  materialFacts: string[];
  verified: boolean;
}

export interface CourtroomConfig {
  caseSlug: string;
  userRole: PracticeRole;
  aiRole: AiRole;
  difficulty: Difficulty;
  mode: PracticeMode;
  durationMinutes: number;
  hideJudgment: boolean;
  cameraEnabled: boolean;
}

const FILLER_WORDS = [
  "um",
  "uh",
  "erm",
  "hmm",
  "basically",
  "actually",
  "you know",
  "i mean",
  "sort of",
  "kind of",
];

const SPEECH_SPEEDS: Record<"calm" | "natural" | "brisk", number> = {
  calm: 1.05,
  natural: 1.2,
  brisk: 1.35,
};

function countFillers(text: string): { word: string; count: number }[] {
  const haystack = ` ${text.toLowerCase().replace(/[^a-z\s]/g, " ").replace(/\s+/g, " ")} `;
  const out: { word: string; count: number }[] = [];
  for (const filler of FILLER_WORDS) {
    const needle = ` ${filler} `;
    let count = 0;
    let index = haystack.indexOf(needle);
    while (index !== -1) {
      count += 1;
      index = haystack.indexOf(needle, index + needle.length - 1);
    }
    if (count) out.push({ word: filler, count });
  }
  return out.sort((a, b) => b.count - a.count);
}

/** Slide-over on small screens, fixed column on large screens. */
function SidePanel({
  side,
  open,
  onClose,
  label,
  children,
}: {
  side: "left" | "right";
  open: boolean;
  onClose: () => void;
  label: string;
  children: ReactNode;
}) {
  const isLeft = side === "left";
  return (
    <>
      <div
        className={cn(
          "fixed inset-0 z-40 bg-[color-mix(in_oklab,var(--surface-page)_55%,#000)] backdrop-blur-sm lg:hidden",
          open ? "animate-fade" : "hidden",
        )}
        onClick={onClose}
        aria-hidden="true"
      />
      <aside
        aria-label={label}
        className={cn(
          "z-50 flex min-h-0 flex-col border-hairline bg-[var(--surface-glass-strong)] backdrop-blur-2xl",
          "fixed inset-y-0 w-[88%] max-w-sm transition-transform duration-300 ease-[var(--ease-out-soft)]",
          isLeft ? "left-0 border-r" : "right-0 border-l",
          open
            ? "translate-x-0 shadow-[var(--shadow-lifted)]"
            : isLeft
              ? "-translate-x-full"
              : "translate-x-full",
          "lg:static lg:z-auto lg:w-auto lg:max-w-none lg:translate-x-0 lg:shadow-none",
        )}
      >
        <div className="flex items-center justify-between border-b border-hairline px-4 py-3 lg:hidden">
          <span className="text-[0.72rem] font-semibold uppercase tracking-[0.16em] text-tertiary">
            {label}
          </span>
          <Button variant="ghost" size="icon" aria-label="Close panel" onClick={onClose}>
            <IconClose className="size-4" />
          </Button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto p-4 lg:p-5">{children}</div>
      </aside>
    </>
  );
}

/** Local self-view. Video never leaves the device and is never recorded here. */
function CameraPreview({ active, onError }: { active: boolean; onError: (message: string) => void }) {
  const videoRef = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    if (!active || typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      return;
    }
    let cancelled = false;
    let stream: MediaStream | null = null;

    navigator.mediaDevices
      .getUserMedia({ video: { width: { ideal: 640 }, height: { ideal: 480 } } })
      .then((next) => {
        if (cancelled) {
          next.getTracks().forEach((track) => track.stop());
          return;
        }
        stream = next;
        if (videoRef.current) {
          videoRef.current.srcObject = next;
          void videoRef.current.play().catch(() => {});
        }
      })
      .catch(() => {
        if (!cancelled) {
          onError("Benchroom could not reach your camera. The session continues without it.");
        }
      });

    return () => {
      cancelled = true;
      stream?.getTracks().forEach((track) => track.stop());
    };
  }, [active, onError]);

  if (!active) return null;

  return (
    <div className="relative aspect-[4/3] w-full overflow-hidden rounded-xl border border-hairline bg-[var(--surface-sunken)]">
      <video
        ref={videoRef}
        muted
        playsInline
        className="size-full object-cover [transform:scaleX(-1)]"
      />
      <span className="absolute bottom-2 left-2 rounded-full bg-[color-mix(in_oklab,#000_55%,transparent)] px-2 py-0.5 text-[0.68rem] font-medium text-white">
        Self-view · not recorded
      </span>
    </div>
  );
}

export function CourtroomShell({
  variant,
  sessionId,
  config,
  caseData,
  initialTurns,
  initialCoveredIssueIds,
  notice: initialNotice,
  signedIn,
}: {
  variant: "persisted" | "guest";
  sessionId?: string;
  config: CourtroomConfig;
  caseData: CourtroomCase;
  initialTurns: Turn[];
  initialCoveredIssueIds: string[];
  notice: string | null;
  signedIn: boolean;
}) {
  const router = useRouter();
  const { status } = useApp();

  const isVoice = config.mode !== "text";
  const wantsCamera = config.mode === "voice-camera";
  const limitSeconds = config.durationMinutes > 0 ? config.durationMinutes * 60 : 0;

  const [turns, setTurns] = useState<Turn[]>(initialTurns);
  const [covered, setCovered] = useState<string[]>(initialCoveredIssueIds);
  const [running, setRunning] = useState(false);
  const [paused, setPaused] = useState(false);
  const [ended, setEnded] = useState(false);
  const [muted, setMuted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [notes, setNotes] = useState("");
  const [notice, setNotice] = useState<string | null>(initialNotice);
  const [error, setError] = useState<string | null>(null);
  const [input, setInput] = useState("");
  const [drawer, setDrawer] = useState<"left" | "right" | null>(null);
  const [transcriptOpen, setTranscriptOpen] = useState(false);
  const [cameraOn, setCameraOn] = useState(wantsCamera && config.cameraEnabled);
  const [cameraSeconds, setCameraSeconds] = useState(0);
  const [ending, setEnding] = useState(false);
  const [voiceSupported, setVoiceSupported] = useState(true);
  const [cameraSupported, setCameraSupported] = useState(true);
  const [speechSpeed, setSpeechSpeed] = useState<"calm" | "natural" | "brisk">("natural");

  const endingRef = useRef(false);
  const autoStartedRef = useRef(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const statsRef = useRef({ seconds: 0, words: 0, longestPause: 0 });

  useEffect(() => {
    const w = window as Window & {
      SpeechRecognition?: unknown;
      webkitSpeechRecognition?: unknown;
    };
    setVoiceSupported(Boolean(w.SpeechRecognition || w.webkitSpeechRecognition));
    setCameraSupported(Boolean(navigator.mediaDevices?.getUserMedia));
  }, []);

  const voice = useCourtroomVoice({
    active: isVoice && voiceSupported && running && !paused && !ended && !muted && !busy,
    paused: paused || busy || ended,
    onUtterance: (event: UtteranceEvent) => void sendTurn(event.text, "voice", event),
  });

  // Voice mode is hands-free: the microphone and the clock start the moment the
  // courtroom opens, so nothing has to be switched on or pressed mid-argument.
  useEffect(() => {
    if (!isVoice || !voiceSupported || ended) return;
    if (running || autoStartedRef.current) return;
    autoStartedRef.current = true;
    begin();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isVoice, voiceSupported, running, ended]);

  // Mobile browsers mute speech until it has been started from a real gesture,
  // so the auto-started opening can pass in silence. On the first interaction,
  // unlock audio and re-play the opening if nothing has been heard yet.
  useEffect(() => {
    if (!isVoice || !voiceSupported || ended) return;
    const onFirstGesture = () => {
      voice.unlock();
      if (running && !busy && !voice.hasSpoken) {
        const last = [...turns].reverse().find((turn) => turn.role === "assistant");
        if (last) {
          setBusy(true);
          voice.speak(last.text, () => setBusy(false));
        }
      }
    };
    window.addEventListener("pointerdown", onFirstGesture, { once: true, capture: true });
    window.addEventListener("touchend", onFirstGesture, { once: true, capture: true });
    return () => {
      window.removeEventListener("pointerdown", onFirstGesture, true);
      window.removeEventListener("touchend", onFirstGesture, true);
    };
  }, [isVoice, voiceSupported, ended, running, busy, turns, voice.unlock, voice.speak, voice.hasSpoken]);

  /* ---------------------------------------------------------------- */
  /* Timer                                                             */
  /* ---------------------------------------------------------------- */

  useEffect(() => {
    if (!running || paused || ended) return;
    const id = window.setInterval(() => setElapsed((value) => value + 1), 1000);
    return () => window.clearInterval(id);
  }, [running, paused, ended]);

  useEffect(() => {
    if (!cameraOn || !running || paused || ended) return;
    const id = window.setInterval(() => setCameraSeconds((value) => value + 1), 1000);
    return () => window.clearInterval(id);
  }, [cameraOn, running, paused, ended]);

  useEffect(() => {
    if (!limitSeconds || ended || !running) return;
    if (elapsed >= limitSeconds) void endSession();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [elapsed, limitSeconds, ended, running]);

  /* ---------------------------------------------------------------- */
  /* Autoscroll                                                        */
  /* ---------------------------------------------------------------- */

  useEffect(() => {
    const node = scrollRef.current;
    if (node) node.scrollTo({ top: node.scrollHeight, behavior: "smooth" });
  }, [turns.length, busy, voice.interim]);

  /* ---------------------------------------------------------------- */
  /* Turn handling                                                     */
  /* ---------------------------------------------------------------- */

  async function sendTurn(raw: string, turnMode: "text" | "voice", stats?: UtteranceEvent) {
    const text = raw.trim();
    if (!text || busy || ended || endingRef.current) return;

    if (stats) {
      statsRef.current.seconds += stats.durationMs / 1000;
      statsRef.current.words += countWords(text);
      statsRef.current.longestPause = Math.max(
        statsRef.current.longestPause,
        stats.maxPauseMs / 1000,
      );
    }

    if (!running) setRunning(true);
    setInput("");
    setError(null);

    const history = turns;
    const optimistic: Turn = {
      id: `local-${Date.now()}`,
      sessionId: variant === "persisted" ? (sessionId ?? "session") : "guest",
      index: history.length,
      speaker: "user",
      speakerLabel: "You",
      role: "user",
      text,
      createdAt: new Date().toISOString(),
      mode: turnMode,
      citations: [],
    };
    setTurns((prev) => [...prev, optimistic]);
    setBusy(true);

    const guestConfig = {
      caseSlug: config.caseSlug,
      userRole: config.userRole,
      aiRole: config.aiRole,
      difficulty: config.difficulty,
      hideJudgment: config.hideJudgment,
      durationMinutes: config.durationMinutes,
      mode: config.mode,
    };

    try {
      const res = await fetch("/api/courtroom/turn", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          variant === "persisted"
            ? { sessionId, userText: text, mode: turnMode }
            : { userText: text, mode: turnMode, config: guestConfig, history, coveredIssueIds: covered },
        ),
      });
      const payload = (await res.json().catch(() => null)) as
        | { userTurn?: Turn; aiTurn?: Turn; coveredIssueIds?: string[]; notice?: string; error?: string }
        | null;

      if (!res.ok || !payload?.aiTurn || !payload.userTurn) {
        throw new Error(payload?.error ?? "The courtroom could not answer. Please try again.");
      }

      const { userTurn, aiTurn } = payload;
      setTurns((prev) => [...prev.filter((turn) => turn.id !== optimistic.id), userTurn, aiTurn]);
      if (payload.coveredIssueIds) setCovered(payload.coveredIssueIds);
      if (payload.notice) setNotice(payload.notice);

      if (isVoice && voiceSupported) {
        voice.speak(aiTurn.text, () => setBusy(false));
      } else {
        setBusy(false);
      }
    } catch (err) {
      setTurns((prev) => prev.filter((turn) => turn.id !== optimistic.id));
      setBusy(false);
      setInput(text);
      setError(err instanceof Error ? err.message : "The courtroom could not answer.");
    }
  }

  /* ---------------------------------------------------------------- */
  /* Controls                                                          */
  /* ---------------------------------------------------------------- */

  function begin() {
    setRunning(true);
    setPaused(false);
    setError(null);
    if (isVoice && voiceSupported) {
      const last = [...turns].reverse().find((turn) => turn.role === "assistant");
      if (last) {
        setBusy(true);
        voice.speak(last.text, () => setBusy(false));
      }
    }
  }

  function toggleRun() {
    if (ended) return;
    if (!running) {
      begin();
      return;
    }
    setPaused((value) => {
      const next = !value;
      if (next) {
        voice.stopSpeaking();
        setBusy(false);
      }
      return next;
    });
  }

  function toggleMute() {
    setMuted((value) => {
      const next = !value;
      if (next) voice.stopSpeaking();
      return next;
    });
  }

  function interrupt() {
    voice.interrupt();
    setBusy(false);
  }

  function changeSpeed(next: "calm" | "natural" | "brisk") {
    setSpeechSpeed(next);
    voice.setRate(SPEECH_SPEEDS[next]);
  }

  function buildPresentation(): PresentationMetrics {
    const stats = statsRef.current;
    const pace = stats.seconds > 5 ? Math.round((stats.words / stats.seconds) * 60) : null;
    const spoken = turns
      .filter((turn) => turn.role === "user")
      .map((turn) => turn.text)
      .join(" ");
    return {
      paceWpm: pace,
      speakingSeconds: Math.round(stats.seconds),
      longestPauseSeconds: stats.longestPause > 0 ? Math.round(stats.longestPause * 10) / 10 : null,
      fillerWords: countFillers(spoken),
      // Face-facing is only reported when it is actually measured; Benchroom does
      // not run face detection, so this stays unavailable rather than estimated.
      cameraFacingRatio: null,
      cameraSamples: 0,
    };
  }

  async function endSession() {
    if (endingRef.current || ended) return;
    endingRef.current = true;
    setEnding(true);
    setEnded(true);
    setRunning(false);
    voice.stopSpeaking();
    setBusy(false);

    const guestConfig = {
      caseSlug: config.caseSlug,
      userRole: config.userRole,
      aiRole: config.aiRole,
      difficulty: config.difficulty,
      hideJudgment: config.hideJudgment,
      durationMinutes: config.durationMinutes,
      mode: config.mode,
      cameraEnabled: wantsCamera && config.cameraEnabled,
      recordingConsent: false,
    };

    try {
      const res = await fetch("/api/evaluate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          variant === "persisted"
            ? {
                sessionId,
                elapsedSeconds: elapsed,
                notes,
                presentation: isVoice ? buildPresentation() : null,
              }
            : {
                elapsedSeconds: elapsed,
                notes,
                presentation: isVoice ? buildPresentation() : null,
                config: guestConfig,
                transcript: turns,
              },
        ),
      });
      const payload = (await res.json().catch(() => null)) as
        | { scorecard?: unknown; error?: string }
        | null;

      if (!res.ok || !payload?.scorecard) {
        throw new Error(payload?.error ?? "The scorecard could not be produced. Please try again.");
      }

      if (variant === "persisted") {
        router.push(`/results?session=${sessionId}`);
      } else {
        stashGuestResult(
          payload.scorecard as Parameters<typeof stashGuestResult>[0],
          turns,
          {
            slug: caseData.slug,
            title: caseData.title,
            shortTitle: caseData.shortTitle,
            citation: caseData.citation,
          },
        );
        router.push("/results?guest=1");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "The scorecard could not be produced.");
      setEnded(false);
      setRunning(true);
      endingRef.current = false;
      setEnding(false);
    }
  }

  function takeNotes() {
    const focus = () => document.getElementById("argument-notes")?.focus();
    if (window.matchMedia("(min-width: 1024px)").matches) {
      focus();
    } else {
      setDrawer("right");
      window.setTimeout(focus, 320);
    }
  }

  /* ---------------------------------------------------------------- */
  /* Derived display                                                   */
  /* ---------------------------------------------------------------- */

  const demo = status?.ai.engine === "demo";
  const coveredSet = useMemo(() => new Set(covered), [covered]);

  const speaker = useMemo(() => {
    if (ended) return { label: "Session ended", live: false };
    if (!running) return { label: "Ready when you are", live: false };
    if (paused) return { label: "Paused", live: false };
    if (busy) return { label: `${AI_ROLE_LABELS[config.aiRole]} is considering your submission…`, live: true };
    if (voice.speaking) return { label: `${AI_ROLE_LABELS[config.aiRole]} is speaking`, live: true };
    if (isVoice && muted) return { label: "You are muted — unmute or type", live: false };
    if (voice.interim) return { label: "Listening…", live: true };
    if (isVoice && voice.listening) return { label: "Your turn — the bench is listening", live: true };
    return { label: "Your turn", live: false };
  }, [
    ended,
    running,
    paused,
    busy,
    voice.speaking,
    voice.interim,
    voice.listening,
    isVoice,
    muted,
    config.aiRole,
  ]);

  const statusLine = ended
    ? "Session ended"
    : !running
      ? "Not started"
      : paused
        ? "Paused"
        : "In session";

  return (
    <div className="flex h-dvh flex-col overflow-hidden">
      {/* Top bar */}
      <header className="glass-strong z-30 border-x-0 border-t-0">
        <div className="flex h-14 items-center gap-3 px-3 sm:px-5">
          <Link href="/" aria-label="Benchroom home" className="shrink-0">
            <Logo compact />
          </Link>
          <div className="hidden h-6 w-px bg-[var(--hairline)] sm:block" aria-hidden="true" />
          <div className="min-w-0 flex-1">
            <p className="truncate text-[0.85rem] font-medium text-primary">
              {caseData.shortTitle}
            </p>
            <p className="hidden truncate text-[0.72rem] text-tertiary sm:block">
              {caseData.citation} · {caseData.court}
            </p>
          </div>

          <div className="hidden items-center gap-2 sm:flex">
            <Badge tone={demo ? "caution" : "positive"}>
              <span
                className={cn(
                  "size-1.5 rounded-full",
                  demo ? "bg-[currentColor]" : "bg-[currentColor]",
                )}
                aria-hidden="true"
              />
              {demo ? "Demo mode" : "Live AI"}
            </Badge>
            {notice ? (
              <Badge tone="caution" className="max-w-[14rem] truncate">
                Fallback used
              </Badge>
            ) : null}
          </div>

          <Button
            variant="quiet"
            size="sm"
            className="lg:hidden"
            onClick={() => setDrawer("left")}
          >
            Case
          </Button>
          <Button
            variant="quiet"
            size="sm"
            className="lg:hidden"
            onClick={() => setDrawer("right")}
          >
            Session
          </Button>
        </div>
      </header>

      {/* Workspace */}
      <div className="relative flex min-h-0 flex-1 lg:grid lg:grid-cols-[19rem_minmax(0,1fr)_21rem]">
        {/* Left panel */}
        <SidePanel
          side="left"
          open={drawer === "left"}
          onClose={() => setDrawer(null)}
          label="Case and bench"
        >
          <Reveal variant="up" className="flex flex-col gap-6">
            <div className="flex flex-col gap-3">
              <Eyebrow>Before the court</Eyebrow>
              <h1 className="text-[1.05rem] font-semibold leading-snug tracking-[-0.02em] text-primary">
                {caseData.title}
              </h1>
              <div className="flex flex-wrap items-center gap-2">
                <Badge>{caseData.year}</Badge>
                <Badge tone="accent">{caseData.primaryCategory}</Badge>
                {caseData.verified ? (
                  <Badge tone="positive">Source-checked</Badge>
                ) : (
                  <Badge tone="caution">Unverified</Badge>
                )}
              </div>
              <Link
                href={`/cases/${caseData.slug}`}
                className="text-[0.78rem] font-medium text-secondary underline decoration-[var(--hairline-strong)] underline-offset-4 transition-colors hover:text-primary"
              >
                Open the full case file
              </Link>
            </div>

            <Divider />

            <dl className="flex flex-col gap-3">
              <div className="flex flex-col gap-1">
                <dt className="text-[0.68rem] font-medium uppercase tracking-[0.14em] text-tertiary">
                  You appear as
                </dt>
                <dd className="text-[0.9rem] font-medium text-primary">
                  {ROLE_LABELS[config.userRole]}
                </dd>
              </div>
              <div className="flex flex-col gap-1">
                <dt className="text-[0.68rem] font-medium uppercase tracking-[0.14em] text-tertiary">
                  Ranged against
                </dt>
                <dd className="text-[0.9rem] font-medium text-primary">
                  {AI_ROLE_LABELS[config.aiRole]}
                </dd>
              </div>
              <div className="flex flex-col gap-1">
                <dt className="text-[0.68rem] font-medium uppercase tracking-[0.14em] text-tertiary">
                  Difficulty
                </dt>
                <dd className="text-[0.9rem] font-medium text-primary">{config.difficulty}</dd>
              </div>
            </dl>

            <Divider />

            <div className="flex flex-col gap-3">
              <Eyebrow>Issues before the court</Eyebrow>
              <ol className="flex flex-col gap-2.5">
                {caseData.issues.map((issue, index) => {
                  const done = coveredSet.has(issue.id);
                  return (
                    <li key={issue.id} className="flex gap-2.5">
                      <span
                        className={cn(
                          "mt-0.5 grid size-4 shrink-0 place-items-center rounded-full border text-[0.6rem]",
                          done
                            ? "border-transparent bg-[var(--accent)] text-[var(--text-inverse)]"
                            : "border-hairline-strong text-tertiary",
                        )}
                        aria-hidden="true"
                      >
                        {done ? <IconCheck className="size-3" /> : index + 1}
                      </span>
                      <span
                        className={cn(
                          "text-[0.82rem] leading-relaxed",
                          done ? "text-primary" : "text-secondary",
                        )}
                      >
                        {issue.text}
                      </span>
                    </li>
                  );
                })}
              </ol>
            </div>

            <Divider />

            <div className="flex flex-col gap-3">
              <Eyebrow>Reference notes</Eyebrow>
              {config.hideJudgment ? (
                <Notice tone="neutral" icon={<IconShield className="size-4" />}>
                  The judgment is hidden for this session. Argue from the facts, the issues and
                  the provisions — the bench will not accept the decision as authority.
                </Notice>
              ) : null}
              {caseData.materialFacts.length ? (
                <ul className="flex flex-col gap-2">
                  {caseData.materialFacts.slice(0, 4).map((fact, index) => (
                    <li key={index} className="flex gap-2.5 text-[0.8rem] leading-relaxed text-secondary">
                      <span className="mt-1.5 size-1 shrink-0 rounded-full bg-[var(--text-tertiary)]" aria-hidden="true" />
                      <span>{fact}</span>
                    </li>
                  ))}
                </ul>
              ) : null}
              {caseData.provisions.length ? (
                <div className="flex flex-col gap-2 pt-1">
                  <span className="text-[0.68rem] font-medium uppercase tracking-[0.14em] text-tertiary">
                    Provisions in issue
                  </span>
                  <ul className="flex flex-wrap gap-1.5">
                    {caseData.provisions.map((provision) => (
                      <li key={provision.label} title={provision.note}>
                        <Badge>{provision.label}</Badge>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </div>
          </Reveal>
        </SidePanel>

        {/* Centre column */}
        <section
          aria-label="Courtroom"
          className="flex min-h-0 flex-1 flex-col border-hairline lg:border-x"
        >
          {/* Speaker indicator */}
          <div className="flex items-center gap-3 border-b border-hairline px-4 py-2.5">
            <span
              className={cn(
                "size-2 shrink-0 rounded-full",
                speaker.live ? "animate-pulse-slow bg-[var(--accent)]" : "bg-[var(--text-tertiary)]",
              )}
              aria-hidden="true"
            />
            <span className="min-w-0 flex-1 truncate text-[0.84rem] font-medium text-primary">
              {speaker.label}
            </span>
            {voice.speaking || busy ? (
              <Button variant="ghost" size="sm" onClick={interrupt}>
                Interrupt
              </Button>
            ) : null}
          </div>

          {/* Conversation */}
          <div ref={scrollRef} className="min-h-0 flex-1 overflow-y-auto px-4 py-5 sm:px-6">
            <div
              className={cn(
                "mx-auto flex w-full max-w-3xl flex-col gap-5",
                running && !ended && "animate-rise",
              )}
            >
              {!running && !ended ? (
                <Reveal variant="up">
                <div className="glass sheen relative flex flex-col gap-4 rounded-2xl p-5">
                  <div className="flex flex-col gap-1.5">
                    <Eyebrow>You are in the courtroom</Eyebrow>
                    <p className="text-[0.95rem] leading-relaxed text-primary">
                      You appear as{" "}
                      <strong className="font-semibold">{ROLE_LABELS[config.userRole]}</strong>{" "}
                      before the{" "}
                      <strong className="font-semibold">{AI_ROLE_LABELS[config.aiRole]}</strong> at{" "}
                      <strong className="font-semibold">{config.difficulty}</strong> difficulty.
                    </p>
                    <p className="text-[0.85rem] leading-relaxed text-secondary">
                      {MODE_LABELS[config.mode]}
                      {limitSeconds ? ` · ${formatClock(limitSeconds)} on the clock` : " · open-ended"}.
                      {" "}Read the opening below, then take the floor.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      size="md"
                      onClick={() => {
                        voice.unlock();
                        begin();
                      }}
                    >
                      <IconPlay className="size-4" />
                      Start the session
                    </Button>
                    <span className="text-[0.78rem] text-tertiary">
                      {isVoice
                        ? "The microphone is live — begin speaking whenever you are ready."
                        : "The timer begins on Start."}
                    </span>
                  </div>
                </div>
                </Reveal>
              ) : null}

              <ConversationList turns={turns} />

              {busy ? (
                <div className="flex items-center gap-1.5 pl-11" aria-label="The bench is considering">
                  <span className="size-1.5 animate-pulse-slow rounded-full bg-[var(--text-tertiary)]" />
                  <span
                    className="size-1.5 animate-pulse-slow rounded-full bg-[var(--text-tertiary)]"
                    style={{ animationDelay: "0.2s" }}
                  />
                  <span
                    className="size-1.5 animate-pulse-slow rounded-full bg-[var(--text-tertiary)]"
                    style={{ animationDelay: "0.4s" }}
                  />
                </div>
              ) : null}

              {voice.interim ? (
                <p className="pl-11 text-[0.85rem] italic text-tertiary">“{voice.interim}”</p>
              ) : null}
            </div>
          </div>

          {/* Banners */}
          <div className="flex flex-col gap-2 px-4 pt-2 sm:px-6">
            {notice ? (
              <Notice tone="caution" icon={<IconSparkle className="size-4" />}>
                <strong className="font-semibold">Demo mode.</strong> {notice}
              </Notice>
            ) : null}
            {error ? <Notice tone="critical">{error}</Notice> : null}
            {voice.error ? <Notice tone="caution">{voice.error}</Notice> : null}
            {isVoice && !voiceSupported ? (
              <Notice tone="caution" icon={<IconMicOff className="size-4" />}>
                This browser does not support speech recognition, so voice input is off. You can
                type every submission — the session works fully.
              </Notice>
            ) : null}
            {wantsCamera && !cameraSupported ? (
              <Notice tone="caution" icon={<IconCameraOff className="size-4" />}>
                This browser does not expose a camera. Continue without it — every session can be
                completed with the camera off.
              </Notice>
            ) : null}
          </div>

          {/* Composer */}
          <div className="border-t border-hairline px-4 py-3 sm:px-6">
            <div className="mx-auto flex w-full max-w-3xl flex-col gap-3">
              {isVoice ? (
                <div className="flex items-center gap-3">
                  <Button
                    variant={muted ? "quiet" : "secondary"}
                    size="icon"
                    aria-pressed={!muted}
                    aria-label={muted ? "Unmute microphone" : "Mute microphone"}
                    title={muted ? "Unmute" : "Mute"}
                    onClick={toggleMute}
                    disabled={ended || !voiceSupported}
                  >
                    {muted ? <IconMicOff className="size-[18px]" /> : <IconMic className="size-[18px]" />}
                  </Button>

                  <div className="flex min-w-0 flex-1 items-center gap-3">
                    <Waveform
                      level={voice.level}
                      active={voice.listening}
                      className="min-w-0 flex-1"
                    />
                    <span className="hidden shrink-0 text-[0.72rem] text-tertiary sm:inline">
                      {ended
                        ? "Ended"
                        : !running
                          ? "Mic off until you start"
                          : muted
                            ? "Muted"
                            : voice.listening
                              ? "Listening"
                              : busy
                                ? "Bench speaking"
                                : "Standby"}
                    </span>
                  </div>

                  {voiceSupported ? (
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={voice.speaking || busy ? "Stop playback" : "Replay the last turn"}
                      title={voice.speaking || busy ? "Stop playback" : "Replay the last turn"}
                      onClick={() => {
                        voice.unlock();
                        if (voice.speaking) {
                          interrupt();
                          return;
                        }
                        const last = [...turns].reverse().find((turn) => turn.role === "assistant");
                        if (last) {
                          setBusy(true);
                          voice.speak(last.text, () => setBusy(false));
                        }
                      }}
                    >
                      {voice.speaking ? (
                        <IconVolumeOff className="size-[18px]" />
                      ) : (
                        <IconVolume className="size-[18px]" />
                      )}
                    </Button>
                  ) : null}

                  {wantsCamera && cameraSupported ? (
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-pressed={cameraOn}
                      aria-label={cameraOn ? "Turn camera off" : "Turn camera on"}
                      title={cameraOn ? "Camera on" : "Camera off"}
                      onClick={() => setCameraOn((value) => !value)}
                    >
                      {cameraOn ? (
                        <IconCamera className="size-[18px]" />
                      ) : (
                        <IconCameraOff className="size-[18px]" />
                      )}
                    </Button>
                  ) : null}
                </div>
              ) : null}

              <div className="flex items-end gap-2">
                <label htmlFor="courtroom-input" className="sr-only">
                  Your submission
                </label>
                <TextArea
                  id="courtroom-input"
                  rows={1}
                  value={input}
                  disabled={ended}
                  onChange={(event) => setInput(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" && !event.shiftKey) {
                      event.preventDefault();
                      void sendTurn(input, "text");
                    }
                  }}
                  placeholder={
                    ended
                      ? "This session has ended."
                      : isVoice
                        ? "Speak, or type your submission here…"
                        : "Type your submission here…"
                  }
                  className="max-h-40 min-h-[2.75rem] flex-1 resize-none py-3"
                />
                <Button
                  size="icon"
                  aria-label="Send submission"
                  title="Send"
                  disabled={ended || busy || !input.trim()}
                  onClick={() => void sendTurn(input, "text")}
                >
                  <IconGavel className="size-[18px]" />
                </Button>
              </div>
              <p className="text-[0.72rem] text-tertiary">
                {isVoice
                  ? "Speak and your submission is sent automatically the moment you pause. You can also type. Benchroom never uploads your microphone audio or video."
                  : "Enter sends · Shift+Enter adds a line. Benchroom never uploads your microphone audio or video."}
              </p>
            </div>
          </div>
        </section>

        {/* Right panel */}
        <SidePanel
          side="right"
          open={drawer === "right"}
          onClose={() => setDrawer(null)}
          label="Session"
        >
          <Reveal variant="up" className="flex flex-col gap-6">
            {/* Timer */}
            <div className="flex flex-col gap-3">
              <Eyebrow>Session timer</Eyebrow>
              <div className="flex items-end justify-between gap-2">
                <span className="font-mono text-[2rem] font-semibold leading-none tracking-[-0.03em] tabular-nums text-primary">
                  {formatClock(elapsed)}
                </span>
                <span className="text-[0.75rem] text-tertiary">
                  {limitSeconds ? `of ${formatClock(limitSeconds)}` : "No limit"}
                </span>
              </div>
              {limitSeconds ? <Progress value={elapsed} max={limitSeconds} tone="neutral" /> : null}
              <p className="text-[0.75rem] text-tertiary">{statusLine}</p>
            </div>

            <Divider />

            {/* Controls */}
            <div className="flex flex-col gap-2.5">
              <Eyebrow>Controls</Eyebrow>
              <Button
                variant={running && !paused ? "quiet" : "primary"}
                size="md"
                className="w-full"
                disabled={ended}
                onClick={toggleRun}
              >
                {running && !paused ? (
                  <>
                    <IconPause className="size-4" /> Pause
                  </>
                ) : (
                  <>
                    <IconPlay className="size-4" /> {running ? "Resume" : "Start"}
                  </>
                )}
              </Button>

              {isVoice ? (
                <Button
                  variant={muted ? "quiet" : "secondary"}
                  size="md"
                  className="w-full"
                  disabled={ended || !voiceSupported}
                  aria-pressed={!muted}
                  onClick={toggleMute}
                >
                  {muted ? (
                    <>
                      <IconMicOff className="size-4" /> Unmute
                    </>
                  ) : (
                    <>
                      <IconMic className="size-4" /> Mute
                    </>
                  )}
                </Button>
              ) : null}

              {wantsCamera && cameraSupported ? (
                <Button
                  variant={cameraOn ? "secondary" : "quiet"}
                  size="md"
                  className="w-full"
                  disabled={ended}
                  aria-pressed={cameraOn}
                  onClick={() => setCameraOn((value) => !value)}
                >
                  {cameraOn ? (
                    <>
                      <IconCamera className="size-4" /> Camera on
                    </>
                  ) : (
                    <>
                      <IconCameraOff className="size-4" /> Camera off
                    </>
                  )}
                </Button>
              ) : null}

              <Button
                variant="secondary"
                size="md"
                className="w-full"
                onClick={() => setTranscriptOpen(true)}
              >
                <IconTranscript className="size-4" /> View transcript
              </Button>
              <Button variant="secondary" size="md" className="w-full" onClick={takeNotes}>
                <IconGavel className="size-4" /> Take notes
              </Button>
              <Button
                variant="danger"
                size="md"
                className="w-full"
                disabled={ending}
                onClick={() => void endSession()}
              >
                <IconStop className="size-4" /> {ending ? "Scoring…" : "End session"}
              </Button>
            </div>

            {isVoice && voiceSupported ? (
              <>
                <Divider />
                <div className="flex flex-col gap-3">
                  <Eyebrow>Voice</Eyebrow>
                  <div className="flex flex-col gap-2">
                    <span className="text-[0.78rem] font-medium text-primary">Speaking pace</span>
                    <SegmentedControl
                      label="Speaking pace"
                      value={speechSpeed}
                      onChange={changeSpeed}
                      options={[
                        { value: "calm", label: "Calm" },
                        { value: "natural", label: "Natural" },
                        { value: "brisk", label: "Brisk" },
                      ]}
                    />
                  </div>
                  {voice.voices.length ? (
                    <label className="flex flex-col gap-2">
                      <span className="text-[0.78rem] font-medium text-primary">
                        Speaking voice
                      </span>
                      <Select
                        value={voice.voiceURI ?? ""}
                        onChange={(event) => voice.setVoiceURI(event.target.value)}
                      >
                        {voice.voices.map((option) => (
                          <option key={option.uri} value={option.uri}>
                            {option.label}
                          </option>
                        ))}
                      </Select>
                    </label>
                  ) : null}
                  <p className="text-[0.72rem] leading-relaxed text-tertiary">
                    Speech is synthesised on your device — Benchroom never uploads your voice.
                  </p>
                </div>
              </>
            ) : null}

            {wantsCamera && cameraOn ? (
              <>
                <Divider />
                <div className="flex flex-col gap-2">
                  <div className="flex items-center justify-between">
                    <Eyebrow>Self-view</Eyebrow>
                    <span className="text-[0.72rem] text-tertiary">
                      on · {formatClock(cameraSeconds)}
                    </span>
                  </div>
                  <CameraPreview active={cameraOn && !ended} onError={setError} />
                  <p className="text-[0.72rem] leading-relaxed text-tertiary">
                    Processed in your browser and never stored. Benchroom does not assess your
                    appearance, and every session can be completed with the camera off.
                  </p>
                </div>
              </>
            ) : null}

            <Divider />

            {/* Issues covered */}
            <div className="flex flex-col gap-3">
              <div className="flex items-center justify-between">
                <Eyebrow>Issues covered</Eyebrow>
                <span className="text-[0.72rem] text-tertiary">
                  {covered.length}/{caseData.issues.length}
                </span>
              </div>
              <Progress value={covered.length} max={Math.max(1, caseData.issues.length)} />
              {covered.length ? (
                <ul className="flex flex-col gap-2">
                  {caseData.issues
                    .filter((issue) => coveredSet.has(issue.id))
                    .map((issue) => (
                      <li key={issue.id} className="flex gap-2 text-[0.8rem] leading-relaxed text-secondary">
                        <IconCheck className="mt-0.5 size-3.5 shrink-0 text-[var(--accent)]" />
                        <span>{issue.text}</span>
                      </li>
                    ))}
                </ul>
              ) : (
                <p className="text-[0.8rem] leading-relaxed text-tertiary">
                  {pluralise(caseData.issues.length, "issue")} before the court. Those you argue
                  will be ticked here as the session runs.
                </p>
              )}
            </div>

            <Divider />

            {/* Notes */}
            <div className="flex flex-col gap-2">
              <Eyebrow>Argument notes</Eyebrow>
              <label htmlFor="argument-notes" className="sr-only">
                Argument notes
              </label>
              <TextArea
                id="argument-notes"
                rows={6}
                value={notes}
                onChange={(event) => setNotes(event.target.value)}
                placeholder="Capture authorities, distinctions and points you do not want to lose…"
              />
              <p className="text-[0.72rem] text-tertiary">
                {signedIn
                  ? "Saved with this session when you end it."
                  : "Kept in this browser only — sign in to save sessions."}
              </p>
            </div>
          </Reveal>
        </SidePanel>
      </div>

      {/* Transcript */}
      <Modal
        open={transcriptOpen}
        onClose={() => setTranscriptOpen(false)}
        title="Session transcript"
        description="Exactly what was said, in order. Benchroom does not retain your audio or video."
        size="lg"
        footer={
          <Button variant="secondary" onClick={() => setTranscriptOpen(false)}>
            Close
          </Button>
        }
      >
        {turns.length ? (
          <ConversationList turns={turns} />
        ) : (
          <p className="py-6 text-center text-[0.85rem] text-tertiary">
            Nothing has been said yet.
          </p>
        )}
      </Modal>
    </div>
  );
}
