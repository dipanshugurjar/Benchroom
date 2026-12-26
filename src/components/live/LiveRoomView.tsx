"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Badge, Button, Card, Notice, Eyebrow } from "@/components/ui/primitives";
import { Field, SegmentedControl, TextInput } from "@/components/ui/form";
import { Reveal } from "@/components/ui/Reveal";
import {
  IconCamera,
  IconCameraOff,
  IconCheck,
  IconGavel,
  IconMic,
  IconMicOff,
  IconSparkle,
  IconTranscript,
  IconUser,
  IconVolume,
  IconVolumeOff,
} from "@/components/ui/Icons";
import {
  LIVE_SIDE_LABELS,
  LIVE_SIDE_SHORT,
  type LiveMessage,
  type LiveSeat,
  type LiveSide,
  type PublicLiveParticipant,
  type PublicLiveRoom,
} from "@/lib/types";
import { loadSeat, saveSeat, useLiveRoom } from "@/lib/hooks/useLiveRoom";
import { useCourtroomVoice } from "@/lib/hooks/useCourtroomVoice";
import { cn, initials } from "@/lib/utils";

/**
 * The live moot room. Two video tiles, a shared transcript with the bench, and
 * the controls to talk, type, ask the bench and close the moot. When no seat is
 * held yet it offers the free seat instead.
 */

/* ------------------------------------------------------------------ */
/* Video tile                                                          */
/* ------------------------------------------------------------------ */

function VideoTile({
  stream,
  name,
  side,
  micOn,
  cameraOn,
  isSelf,
  online,
  waiting,
}: {
  stream: MediaStream | null;
  name: string;
  side?: LiveSide;
  micOn: boolean;
  cameraOn: boolean;
  isSelf: boolean;
  online: boolean;
  waiting?: boolean;
}) {
  const ref = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (el.srcObject !== stream) el.srcObject = stream;
  }, [stream]);

  const showVideo = Boolean(stream && cameraOn && stream.getVideoTracks().length > 0);

  return (
    <div className="relative aspect-video min-w-0 overflow-hidden rounded-xl border border-hairline bg-[var(--surface-sunken)] sm:rounded-2xl">
      {showVideo ? (
        <video
          ref={ref}
          autoPlay
          playsInline
          muted={isSelf}
          className="size-full object-cover"
        />
      ) : (
        <div className="grid size-full place-items-center px-2">
          <div className="flex flex-col items-center gap-1.5 text-center sm:gap-2">
            <span className="grid size-10 place-items-center rounded-full bg-[var(--surface-glass-subtle)] text-[0.95rem] font-semibold text-secondary sm:size-14 sm:text-[1.1rem]">
              {waiting ? (
                <IconUser className="size-5 sm:size-6" />
              ) : (
                initials(name) || <IconUser className="size-5 sm:size-6" />
              )}
            </span>
            <p className="text-[0.72rem] leading-snug text-secondary sm:text-[0.82rem]">
              {waiting ? "Waiting for the other counsel…" : "Camera off"}
            </p>
          </div>
        </div>
      )}

      <div className="absolute inset-x-2 bottom-2 flex items-center gap-1.5 sm:inset-x-2.5 sm:bottom-2.5 sm:gap-2">
        <span className="flex min-w-0 items-center gap-1 rounded-full bg-[color-mix(in_oklab,black_55%,transparent)] px-2 py-1 text-[0.68rem] font-medium text-white backdrop-blur-sm sm:gap-1.5 sm:px-2.5 sm:text-[0.72rem]">
          {side ? LIVE_SIDE_SHORT[side] : "Counsel"}
          <span className="opacity-70">·</span>
          <span className="max-w-[4.5rem] truncate sm:max-w-[7rem]">{name}</span>
        </span>
        <span className="ml-auto flex shrink-0 items-center gap-1 sm:gap-1.5">
          <span
            className="grid size-5 place-items-center rounded-full bg-[color-mix(in_oklab,black_55%,transparent)] text-white backdrop-blur-sm sm:size-6"
            aria-label={micOn ? "Microphone on" : "Microphone off"}
          >
            {micOn ? <IconMic className="size-3.5" /> : <IconMicOff className="size-3.5" />}
          </span>
          {!showVideo ? null : (
            <span className="hidden size-6 place-items-center rounded-full bg-[color-mix(in_oklab,black_55%,transparent)] text-white backdrop-blur-sm sm:grid">
              <IconCamera className="size-3.5" />
            </span>
          )}
        </span>
      </div>

      {!isSelf ? (
        <span
          className={cn(
            "absolute right-2.5 top-2.5 size-2.5 rounded-full",
            online ? "bg-[#4a8f6a]" : "bg-[#8a8f98]",
          )}
          aria-label={online ? "Opponent online" : "Opponent offline"}
          title={online ? "Online" : "Offline"}
        />
      ) : null}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Transcript                                                          */
/* ------------------------------------------------------------------ */

function MessageRow({ message }: { message: LiveMessage }) {
  if (message.kind === "system") {
    return (
      <li className="flex items-center gap-3 py-1">
        <span className="h-px flex-1 bg-[var(--hairline)]" />
        <span className="shrink-0 text-[0.72rem] text-tertiary">{message.text}</span>
        <span className="h-px flex-1 bg-[var(--hairline)]" />
      </li>
    );
  }

  if (message.kind === "judge") {
    return (
      <li className="flex gap-3 rounded-xl border border-[color-mix(in_oklab,var(--accent)_34%,transparent)] bg-[var(--accent-soft)] px-4 py-3">
        <span className="mt-0.5 text-[color-mix(in_oklab,var(--accent)_82%,var(--text-primary))]">
          <IconGavel className="size-4" />
        </span>
        <div className="flex flex-col gap-1">
          <span className="text-[0.72rem] font-semibold uppercase tracking-[0.12em] text-[color-mix(in_oklab,var(--accent)_78%,var(--text-primary))]">
            The Bench
          </span>
          <p className="text-pretty text-[0.9rem] leading-relaxed text-primary">{message.text}</p>
        </div>
      </li>
    );
  }

  const isChat = message.kind === "chat";
  return (
    <li className="flex flex-col gap-1">
      <span className="flex items-center gap-2 text-[0.72rem] text-tertiary">
        {message.side ? (
          <Badge tone={message.side === "petitioner" ? "accent" : "neutral"}>
            {LIVE_SIDE_SHORT[message.side]}
          </Badge>
        ) : null}
        <span className="font-medium text-secondary">{message.authorLabel}</span>
        {isChat ? <span className="italic">aside</span> : <span className="italic">on the record</span>}
      </span>
      <p
        className={cn(
          "rounded-xl px-3.5 py-2.5 text-[0.88rem] leading-relaxed",
          isChat
            ? "border border-hairline bg-[var(--surface-glass-subtle)] text-secondary"
            : "bg-[var(--surface-sunken)] text-primary",
        )}
      >
        {message.text}
      </p>
    </li>
  );
}

/* ------------------------------------------------------------------ */
/* Seat selection (no seat held yet)                                   */
/* ------------------------------------------------------------------ */

function SeatPicker({
  roomId,
  room,
  onSeated,
}: {
  roomId: string;
  room: PublicLiveRoom;
  onSeated: (seat: LiveSeat) => void;
}) {
  const [name, setName] = useState("");
  const [side, setSide] = useState<LiveSide>(room.openSeats[0] ?? "petitioner");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const take = useCallback(async () => {
    if (!name.trim()) return setError("Tell us your name first.");
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/live/rooms/${roomId}/join`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ name: name.trim(), side }),
      });
      const data = (await res.json()) as { seat?: LiveSeat; error?: string };
      if (!res.ok || !data.seat) {
        setError(data.error ?? "That seat could not be taken.");
        return;
      }
      saveSeat(roomId, data.seat);
      onSeated(data.seat);
    } catch {
      setError("That seat could not be taken. Please try again.");
    } finally {
      setBusy(false);
    }
  }, [name, side, roomId, onSeated]);

  return (
    <Reveal variant="up">
    <Card className="mx-auto flex w-full max-w-md flex-col gap-5">
      <div className="flex flex-col gap-2">
        <Eyebrow>Live moot</Eyebrow>
        <h1 className="text-balance text-[1.35rem] font-semibold leading-snug text-primary">
          {room.topic.title}
        </h1>
        <p className="text-[0.85rem] text-secondary">
          {room.openSeats.length
            ? `The ${room.openSeats.map((s) => LIVE_SIDE_SHORT[s]).join(" and ")} seat is free.`
            : "Both seats are taken."}
        </p>
      </div>

      {room.openSeats.length === 0 ? (
        <Notice tone="caution">
          This moot already has both counsel. Ask the host to open a new room if you want to argue.
        </Notice>
      ) : (
        <>
          <Field label="Your name" htmlFor="seat-name">
            <TextInput
              id="seat-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. R. Iyer"
              maxLength={60}
              autoComplete="name"
            />
          </Field>
          <Field label="Your side">
            <SegmentedControl<LiveSide>
              label="Your side"
              value={side}
              onChange={setSide}
              options={room.openSeats.map((s) => ({ value: s, label: LIVE_SIDE_SHORT[s] }))}
            />
          </Field>
          {error ? <Notice tone="critical">{error}</Notice> : null}
          <Button size="lg" onClick={() => void take()} disabled={busy}>
            <IconGavel className="size-4" />
            {busy ? "Taking the seat…" : `Take the ${LIVE_SIDE_SHORT[side]} seat`}
          </Button>
        </>
      )}
    </Card>
    </Reveal>
  );
}

/* ------------------------------------------------------------------ */
/* Room view                                                           */
/* ------------------------------------------------------------------ */

export function LiveRoomView({ roomId }: { roomId: string }) {
  const router = useRouter();
  const [seat, setSeat] = useState<LiveSeat | null | undefined>(undefined);
  const [peek, setPeek] = useState<PublicLiveRoom | null>(null);
  const [peekError, setPeekError] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [channel, setChannel] = useState<"submission" | "note">("submission");
  const [copied, setCopied] = useState(false);
  const [voice, setVoice] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const live = useLiveRoom(roomId, seat ?? null);
  const scrollRef = useRef<HTMLDivElement>(null);

  /* The bench speaks aloud on request. The hook primes the synthesiser from a
     user gesture, which is what makes playback work on mobile Safari. */
  const { speak: speakBench, stopSpeaking: stopBenchVoice } = useCourtroomVoice({
    active: false,
    paused: true,
    onUtterance: () => {},
  });
  const toggleVoice = useCallback(() => {
    setVoice((on) => {
      if (on) stopBenchVoice();
      return !on;
    });
  }, [stopBenchVoice]);

  useEffect(() => {
    setSeat(loadSeat(roomId));
  }, [roomId]);

  /* Before a seat is held, read the room so we can offer the free seat. */
  useEffect(() => {
    if (seat !== null) return; // only when explicitly no seat
    let stopped = false;
    fetch(`/api/live/rooms/${roomId}`, { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error())))
      .then((data: { room: PublicLiveRoom }) => {
        if (!stopped) setPeek(data.room);
      })
      .catch(() => {
        if (!stopped) setPeekError("That moot room does not exist.");
      });
    return () => {
      stopped = true;
    };
  }, [roomId, seat]);

  /* Keep the transcript pinned to the newest message. */
  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [live.messages.length, live.room?.status]);

  /* Voice the bench to the room when enabled. */
  const spokenRef = useRef(0);
  useEffect(() => {
    const judges = live.messages.filter((m) => m.kind === "judge");
    if (!voice) {
      spokenRef.current = judges.length;
      return;
    }
    for (let i = spokenRef.current; i < judges.length; i += 1) speakBench(judges[i].text);
    spokenRef.current = judges.length;
  }, [voice, live.messages, speakBench]);

  const inviteUrl =
    typeof window !== "undefined" ? `${window.location.origin}/live/${roomId}` : `/live/${roomId}`;

  const copyInvite = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(inviteUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setNotice("Copy the code below and share it with your opponent.");
    }
  }, [inviteUrl]);

  const submit = useCallback(async () => {
    const text = draft.trim();
    if (!text) return;
    setDraft("");
    await live.send(text, channel === "note" ? "chat" : "submission");
  }, [draft, live, channel]);

  const leave = useCallback(async () => {
    await live.leave();
    router.push("/live");
  }, [live, router]);

  /* ---------------- loading / not found ---------------- */

  if (seat === undefined) {
    return (
      <div className="mx-auto w-full max-w-md px-4 py-16 text-center text-[0.85rem] text-tertiary">
        Entering the courtroom…
      </div>
    );
  }

  if (seat === null) {
    return (
      <div className="mx-auto w-full max-w-md px-4 py-14">
        {peekError ? (
          <Card className="flex flex-col items-center gap-3 text-center">
            <Notice tone="critical">{peekError}</Notice>
            <Link href="/live" className="text-[0.85rem] text-secondary underline-offset-4 hover:underline">
              Back to the lobby
            </Link>
          </Card>
        ) : peek ? (
          <SeatPicker roomId={roomId} room={peek} onSeated={setSeat} />
        ) : (
          <p className="text-center text-[0.85rem] text-tertiary">Opening the room…</p>
        )}
      </div>
    );
  }

  /* ---------------- seated ---------------- */

  const room = live.room;
  const me = live.me;
  const peer = live.peer;
  const ended = room?.status === "ended";
  const hasVideo = Boolean(live.localStream?.getVideoTracks().length);
  const hasAudio = Boolean(live.localStream?.getAudioTracks().length);

  const peerConnectionLabel =
    live.peerState === "connected"
      ? "Connected"
      : live.peerState === "connecting"
        ? "Connecting…"
        : live.bothPresent
          ? "Negotiating…"
          : "Waiting";

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-4 sm:px-6 sm:py-8">
      {/* Header */}
      <Reveal variant="up" className="flex flex-wrap items-start gap-2 sm:items-center sm:gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
            <Badge tone={ended ? "neutral" : live.bothPresent ? "positive" : "caution"}>
              {ended ? "Concluded" : live.bothPresent ? "Live" : "Waiting for counsel"}
            </Badge>
            {room ? (
              <Badge tone={room.engine === "live" ? "accent" : "neutral"}>
                {room.engine === "live" ? "AI bench · live" : "AI bench · demo"}
              </Badge>
            ) : null}
            <span className="text-[0.75rem] text-tertiary">Room</span>
            <span className="rounded-md bg-[var(--surface-sunken)] px-2 py-0.5 font-mono text-[0.78rem] tracking-[0.18em] text-secondary">
              {roomId}
            </span>
          </div>
          <h1 className="mt-2 text-balance text-[1.15rem] font-semibold leading-snug text-primary sm:text-[1.35rem]">
            {room?.topic.title ?? "Live moot"}
          </h1>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant={voice ? "quiet" : "ghost"}
            size="icon"
            aria-label={voice ? "Mute the bench" : "Voice the bench aloud"}
            title={voice ? "Bench voice on" : "Bench voice off"}
            onClick={toggleVoice}
          >
            {voice ? <IconVolume className="size-[18px]" /> : <IconVolumeOff className="size-[18px]" />}
          </Button>
          <Button variant="secondary" size="sm" onClick={() => void copyInvite()}>
            {copied ? <IconCheck className="size-4" /> : null}
            {copied ? "Copied" : "Copy invite"}
          </Button>
        </div>
      </Reveal>

      {live.error ? (
        <Notice tone="critical" className="mt-4">
          {live.error}
        </Notice>
      ) : null}
      {live.mediaError ? (
        <Notice tone="caution" className="mt-4">
          {live.mediaError}
        </Notice>
      ) : null}
      {live.peerState === "failed" ? (
        <Notice tone="caution" className="mt-4">
          The direct video link dropped. Reconnecting the call — you can keep arguing over text
          meanwhile.
        </Notice>
      ) : null}
      {notice ? (
        <Notice tone="neutral" className="mt-4">
          {notice}
        </Notice>
      ) : null}

      <div className="mt-4 grid gap-4 sm:mt-5 sm:gap-5 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
        {/* Left: video + controls */}
        <Reveal variant="up" delay={90} className="flex flex-col gap-3 sm:gap-4">
          <div className="grid grid-cols-2 gap-2 sm:gap-3">
            <VideoTile
              stream={live.remoteStream}
              name={peer?.name ?? "Opponent"}
              side={peer?.side}
              micOn={peer?.micOn ?? false}
              cameraOn={peer?.cameraOn ?? false}
              isSelf={false}
              online={peer?.online ?? false}
              waiting={!peer}
            />
            <VideoTile
              stream={live.localStream}
              name={me?.name ?? "You"}
              side={me?.side}
              micOn={live.micOn}
              cameraOn={live.cameraOn}
              isSelf
              online
            />
          </div>

          <Card inset={false} className="flex flex-wrap items-center gap-2 p-3">
            <Button
              variant={live.micOn ? "quiet" : "danger"}
              size="sm"
              onClick={live.toggleMic}
              disabled={!hasAudio}
            >
              {live.micOn ? <IconMic className="size-4" /> : <IconMicOff className="size-4" />}
              {live.micOn ? "Mic on" : "Mic off"}
            </Button>
            <Button
              variant={live.cameraOn ? "quiet" : "danger"}
              size="sm"
              onClick={live.toggleCamera}
              disabled={!hasVideo}
            >
              {live.cameraOn ? <IconCamera className="size-4" /> : <IconCameraOff className="size-4" />}
              {live.cameraOn ? "Camera on" : "Camera off"}
            </Button>
            <span className="ml-auto flex items-center gap-2 text-[0.74rem] text-tertiary">
              <span
                className={cn(
                  "size-2 rounded-full",
                  live.peerState === "connected" ? "bg-[#4a8f6a]" : "bg-[#c9962f]",
                )}
              />
              {peerConnectionLabel}
            </span>
          </Card>

          {!live.bothPresent ? (
            <Card className="flex flex-col gap-2">
              <Eyebrow>Invite your opponent</Eyebrow>
              <p className="text-[0.85rem] leading-relaxed text-secondary">
                Share this link or the room code{" "}
                <span className="font-mono tracking-[0.18em] text-primary">{roomId}</span>. The
                bench opens the session the moment both counsel are seated.
              </p>
              <p className="truncate rounded-lg bg-[var(--surface-sunken)] px-3 py-2 font-mono text-[0.76rem] text-tertiary">
                {inviteUrl}
              </p>
            </Card>
          ) : null}

          {ended && room?.ruling ? (
            <Card className="flex flex-col gap-2 border-[color-mix(in_oklab,var(--accent)_34%,transparent)]">
              <span className="flex items-center gap-2 text-[0.72rem] font-semibold uppercase tracking-[0.14em] text-[color-mix(in_oklab,var(--accent)_78%,var(--text-primary))]">
                <IconGavel className="size-4" /> The ruling
              </span>
              <p className="text-pretty text-[0.95rem] leading-relaxed text-primary">{room.ruling}</p>
            </Card>
          ) : null}
        </Reveal>

        {/* Right: transcript + composer */}
        <Reveal variant="up" delay={160} className="min-w-0">
          <Card
            inset={false}
            className="flex max-h-[60vh] min-h-[20rem] flex-col overflow-hidden sm:max-h-[70vh] sm:min-h-[26rem]"
          >
          <div className="flex items-center gap-2 border-b border-hairline px-4 py-3">
            <IconTranscript className="size-4 text-tertiary" />
            <span className="text-[0.82rem] font-medium text-primary">Courtroom record</span>
            <span className="ml-auto text-[0.72rem] text-tertiary">
              {live.messages.length} entries
            </span>
          </div>

          <div ref={scrollRef} className="flex-1 overflow-y-auto px-4 py-4">
            {live.loading ? (
              <p className="text-[0.82rem] text-tertiary">Loading the record…</p>
            ) : live.messages.length === 0 ? (
              <p className="text-[0.82rem] text-tertiary">
                The record is empty. It begins when both counsel are seated.
              </p>
            ) : (
              <ul className="flex flex-col gap-3.5">
                {live.messages.map((message) => (
                  <MessageRow key={message.id} message={message} />
                ))}
                {live.judgeThinking ? (
                  <li className="text-[0.8rem] italic text-tertiary">The bench is considering…</li>
                ) : null}
              </ul>
            )}
          </div>

          {ended ? (
            <div className="flex flex-wrap items-center gap-2 border-t border-hairline px-4 py-3">
              <span className="text-[0.8rem] text-secondary">This moot has concluded.</span>
              <Button variant="secondary" size="sm" className="ml-auto" onClick={() => void leave()}>
                Leave courtroom
              </Button>
            </div>
          ) : (
            <div className="flex flex-col gap-2 border-t border-hairline px-3 py-3">
              <SegmentedControl<"submission" | "note">
                label="Message channel"
                value={channel}
                onChange={setChannel}
                options={[
                  { value: "submission", label: "Submission" },
                  { value: "note", label: "Quick note" },
                ]}
              />
              <div className="flex items-end gap-2">
                <textarea
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
                      e.preventDefault();
                      void submit();
                    }
                  }}
                  rows={2}
                  maxLength={2000}
                  placeholder={
                    channel === "note"
                      ? "Type a quick note to your opponent…"
                      : "Type a submission to the court…"
                  }
                  aria-label={channel === "note" ? "Your note" : "Your submission"}
                  className="min-h-[3rem] flex-1 resize-y rounded-xl border border-hairline bg-[var(--surface-solid)] px-3.5 py-2.5 text-[0.88rem] leading-relaxed text-primary placeholder:text-tertiary focus:border-[color-mix(in_oklab,var(--accent)_50%,var(--hairline))] focus:outline-none"
                />
                <Button onClick={() => void submit()} disabled={!draft.trim() || live.sending}>
                  {channel === "note" ? "Send" : "File"}
                </Button>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => void live.askBench()}
                  disabled={live.judgeThinking || !live.bothPresent}
                >
                  <IconSparkle className="size-4" />
                  Ask the bench
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={live.ending || !live.bothPresent || live.messages.length === 0}
                  onClick={() => void live.deliverRuling()}
                >
                  <IconGavel className="size-4" />
                  {live.ending ? "Bench is ruling…" : "Deliver ruling & end"}
                </Button>
                <Button variant="ghost" size="sm" className="ml-auto" onClick={() => void leave()}>
                  Leave
                </Button>
              </div>
              <p className="text-[0.72rem] text-tertiary">
                Submissions reach the bench and your opponent; notes stay between counsel. Press
                ⌘/Ctrl + Enter to send.
              </p>
            </div>
          )}
          </Card>
        </Reveal>
      </div>

      {room && room.status !== "ended" ? (
        <Reveal variant="up">
          <p className="mt-5 text-[0.74rem] text-tertiary">
            You are arguing for the{" "}
            <span className="font-medium text-secondary">
              {me ? LIVE_SIDE_LABELS[me.side] : "your side"}
            </span>
            . The bench is AI and its ruling is a practice decision on the arguments made here.
          </p>
        </Reveal>
      ) : null}
    </div>
  );
}
