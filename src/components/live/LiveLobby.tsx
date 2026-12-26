"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Badge,
  Button,
  Card,
  EmptyState,
  Eyebrow,
  Notice,
  SectionHeading,
} from "@/components/ui/primitives";
import { Field, SegmentedControl, TextArea, TextInput } from "@/components/ui/form";
import { Reveal } from "@/components/ui/Reveal";
import { IconArrowRight, IconGavel, IconSparkle, IconUser } from "@/components/ui/Icons";
import {
  LIVE_SIDES,
  LIVE_SIDE_SHORT,
  type LiveSide,
  type LiveTopic,
  type PublicLiveRoom,
} from "@/lib/types";
import { saveSeat } from "@/lib/hooks/useLiveRoom";
import { formatDateTime } from "@/lib/utils";

/**
 * The live 1v1 lobby. Three ways in: start a moot and take a seat, walk into a
 * public moot that is still waiting for a second counsel, or enter a room code
 * someone shared with you.
 */

const MOTIONS: { title: string; blurb: string }[] = [
  {
    title: "This House believes capital punishment has no place in a constitutional democracy",
    blurb: "Death penalty · Articles 14, 19 and 21",
  },
  {
    title: "Freedom of speech must yield to the reputation of public officials",
    blurb: "Defamation · Article 19(2)",
  },
  {
    title: "Judicial review of the basic structure is anti-democratic and should end",
    blurb: "Constitutional law · Kesavananda",
  },
  {
    title: "Predictive policing by private algorithms is unconstitutional",
    blurb: "Privacy · Puttaswamy",
  },
  {
    title: "Reservation in private employment is necessary for substantive equality",
    blurb: "Equality · Articles 15 and 16",
  },
  {
    title: "Sedition has no place on the statute book",
    blurb: "Criminal law · Speech and dissent",
  },
];

interface CaseRow {
  slug: string;
  shortTitle: string;
  citation: string;
  year: number;
}

type Tab = "motions" | "cases" | "custom";

export function LiveLobby() {
  const router = useRouter();

  const [name, setName] = useState("");
  const [side, setSide] = useState<LiveSide>("petitioner");
  const [tab, setTab] = useState<Tab>("motions");

  const [motionIndex, setMotionIndex] = useState(0);
  const [cases, setCases] = useState<CaseRow[] | null>(null);
  const [caseQuery, setCaseQuery] = useState("");
  const [caseSlug, setCaseSlug] = useState<string | null>(null);
  const [custom, setCustom] = useState("");

  const [visibility, setVisibility] = useState<"public" | "private">("public");
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [rooms, setRooms] = useState<PublicLiveRoom[] | null>(null);
  const [joiningId, setJoiningId] = useState<string | null>(null);
  const [code, setCode] = useState("");

  /* Open rooms, refreshed while the lobby is open. */
  useEffect(() => {
    let stopped = false;
    const load = async () => {
      try {
        const res = await fetch("/api/live/rooms", { cache: "no-store" });
        if (!res.ok) throw new Error();
        const data = (await res.json()) as { rooms: PublicLiveRoom[] };
        if (!stopped) setRooms(data.rooms);
      } catch {
        if (!stopped) setRooms([]);
      }
    };
    void load();
    const timer = setInterval(load, 4000);
    return () => {
      stopped = true;
      clearInterval(timer);
    };
  }, []);

  /* Case library for the "argue a real case" tab. */
  useEffect(() => {
    if (cases !== null) return;
    fetch("/api/cases")
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error())))
      .then((data: { results: CaseRow[] }) => setCases(data.results))
      .catch(() => setCases([]));
  }, [cases]);

  const buildTopic = useCallback((): LiveTopic => {
    if (tab === "motions") {
      const motion = MOTIONS[motionIndex] ?? MOTIONS[0];
      return { kind: "custom", custom: motion.title, title: motion.title };
    }
    if (tab === "custom") {
      return { kind: "custom", custom: custom.trim(), title: custom.trim() };
    }
    const found = (cases ?? []).find((c) => c.slug === caseSlug);
    return {
      kind: "case",
      caseSlug: caseSlug ?? undefined,
      title: found ? found.shortTitle : "Case moot",
    };
  }, [tab, motionIndex, custom, cases, caseSlug]);

  const createRoom = useCallback(async () => {
    setError(null);
    if (!name.trim()) return setError("Tell us your name first.");
    if (tab === "custom" && custom.trim().length < 3) {
      return setError("Write the statement you want to debate.");
    }
    if (tab === "cases" && !caseSlug) return setError("Choose a case from the library.");

    setCreating(true);
    try {
      const res = await fetch("/api/live/rooms", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ name: name.trim(), side, topic: buildTopic(), visibility }),
      });
      const data = (await res.json()) as {
        room?: PublicLiveRoom;
        seat?: { participantId: string; secret: string };
        error?: string;
      };
      if (!res.ok || !data.room || !data.seat) {
        setError(data.error ?? "The moot could not be created.");
        return;
      }
      saveSeat(data.room.id, data.seat);
      router.push(`/live/${data.room.id}`);
    } catch {
      setError("The moot could not be created. Please try again.");
    } finally {
      setCreating(false);
    }
  }, [name, side, tab, custom, caseSlug, buildTopic, visibility, router]);

  const joinRoom = useCallback(
    async (roomId: string, takenSide: LiveSide) => {
      setError(null);
      if (!name.trim()) return setError("Tell us your name before you take a seat.");
      setJoiningId(roomId);
      try {
        const res = await fetch(`/api/live/rooms/${roomId}/join`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ name: name.trim(), side: takenSide }),
        });
        const data = (await res.json()) as {
          room?: PublicLiveRoom;
          seat?: { participantId: string; secret: string };
          error?: string;
        };
        if (!res.ok || !data.room || !data.seat) {
          setError(data.error ?? "That seat could not be taken.");
          return;
        }
        saveSeat(data.room.id, data.seat);
        router.push(`/live/${data.room.id}`);
      } catch {
        setError("That seat could not be taken. Please try again.");
      } finally {
        setJoiningId(null);
      }
    },
    [name, router],
  );

  const joinByCode = useCallback(async () => {
    const trimmed = code.trim().toUpperCase();
    if (!trimmed) return;
    setError(null);
    try {
      const res = await fetch(`/api/live/rooms/${trimmed}`, { cache: "no-store" });
      if (!res.ok) {
        setError("No moot exists with that code.");
        return;
      }
      const data = (await res.json()) as { room: PublicLiveRoom };
      const open = data.room.openSeats[0];
      if (!open) {
        setError("Both seats in that moot are taken.");
        return;
      }
      await joinRoom(data.room.id, open);
    } catch {
      setError("That code could not be looked up.");
    }
  }, [code, joinRoom]);

  const filteredCases = (cases ?? []).filter((c) => {
    const q = caseQuery.trim().toLowerCase();
    if (!q) return true;
    return `${c.shortTitle} ${c.citation} ${c.year}`.toLowerCase().includes(q);
  });

  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-10 sm:px-6 sm:py-14">
      <Reveal as="header" variant="up" className="flex flex-col gap-3">
        <Eyebrow>Live 1v1</Eyebrow>
        <h1 className="text-balance text-[2rem] font-semibold leading-[1.1] tracking-[-0.035em] text-primary sm:text-[2.4rem]">
          Argue a moot against another person, live
        </h1>
        <p className="max-w-2xl text-pretty text-[0.95rem] leading-relaxed text-secondary">
          Two counsel, one bench. Take a seat, pick a side, and argue any motion or a case from the
          library — or write your own. Camera, voice and text all run in the same room, and the
          bench delivers the ruling at the end.
        </p>
      </Reveal>

      <div className="mt-8 grid gap-6 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)]">
        {/* Start a moot */}
        <Reveal variant="up" delay={90}>
        <Card className="flex flex-col gap-6">
          <SectionHeading eyebrow="Start" title="Open a moot and take a seat" />
          <Field label="Your name" htmlFor="live-name">
            <TextInput
              id="live-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. A. Menon"
              maxLength={60}
              autoComplete="name"
            />
          </Field>

          <Field label="Your side" hint="You argue this side; your opponent takes the other.">
            <SegmentedControl<LiveSide>
              label="Your side"
              value={side}
              onChange={setSide}
              options={LIVE_SIDES.map((s) => ({ value: s, label: LIVE_SIDE_SHORT[s] }))}
            />
          </Field>

          <div className="flex flex-col gap-3">
            <SegmentedControl<Tab>
              label="Topic source"
              value={tab}
              onChange={setTab}
              options={[
                { value: "motions", label: "Motions" },
                { value: "cases", label: "Case library" },
                { value: "custom", label: "Write your own" },
              ]}
            />

            {tab === "motions" ? (
              <div className="flex flex-col gap-2">
                {MOTIONS.map((motion, index) => {
                  const selected = index === motionIndex;
                  return (
                    <button
                      key={motion.title}
                      type="button"
                      onClick={() => setMotionIndex(index)}
                      aria-pressed={selected}
                      className={
                        "flex flex-col gap-0.5 rounded-xl border px-4 py-3 text-left transition-colors duration-200 " +
                        (selected
                          ? "border-[color-mix(in_oklab,var(--accent)_52%,transparent)] bg-[var(--accent-soft)]"
                          : "border-hairline bg-[var(--surface-glass-subtle)] hover:border-hairline-strong")
                      }
                    >
                      <span className="text-[0.85rem] font-medium leading-snug text-primary">
                        {motion.title}
                      </span>
                      <span className="text-[0.74rem] text-tertiary">{motion.blurb}</span>
                    </button>
                  );
                })}
              </div>
            ) : null}

            {tab === "cases" ? (
              <div className="flex flex-col gap-2">
                <TextInput
                  type="search"
                  value={caseQuery}
                  onChange={(e) => setCaseQuery(e.target.value)}
                  placeholder="Search the case library"
                  aria-label="Search cases"
                />
                <div className="max-h-64 overflow-y-auto rounded-xl border border-hairline">
                  {cases === null ? (
                    <p className="px-4 py-3 text-[0.82rem] text-tertiary">Loading cases…</p>
                  ) : filteredCases.length === 0 ? (
                    <p className="px-4 py-3 text-[0.82rem] text-tertiary">No cases match.</p>
                  ) : (
                    filteredCases.map((c) => {
                      const selected = c.slug === caseSlug;
                      return (
                        <button
                          key={c.slug}
                          type="button"
                          onClick={() => setCaseSlug(c.slug)}
                          aria-pressed={selected}
                          className={
                            "flex w-full flex-col gap-0.5 border-b border-hairline px-4 py-2.5 text-left transition-colors last:border-b-0 " +
                            (selected
                              ? "bg-[var(--accent-soft)]"
                              : "hover:bg-[var(--surface-sunken)]")
                          }
                        >
                          <span className="text-[0.83rem] font-medium text-primary">
                            {c.shortTitle}
                          </span>
                          <span className="text-[0.72rem] text-tertiary">
                            {c.citation} · {c.year}
                          </span>
                        </button>
                      );
                    })
                  )}
                </div>
              </div>
            ) : null}

            {tab === "custom" ? (
              <Field label="Your statement" htmlFor="live-custom">
                <TextArea
                  id="live-custom"
                  value={custom}
                  onChange={(e) => setCustom(e.target.value)}
                  placeholder="Frame the proposition both sides will argue, e.g. 'This House would abolish the death penalty.'"
                  maxLength={600}
                  rows={3}
                />
              </Field>
            ) : null}
          </div>

          <Field label="Who can see it">
            <SegmentedControl<"public" | "private">
              label="Visibility"
              value={visibility}
              onChange={setVisibility}
              options={[
                { value: "public", label: "Public lobby" },
                { value: "private", label: "Invite only" },
              ]}
            />
          </Field>

          {error ? <Notice tone="critical">{error}</Notice> : null}

          <div className="flex flex-wrap items-center gap-3">
            <Button size="lg" onClick={() => void createRoom()} disabled={creating}>
              <IconGavel className="size-4" />
              {creating ? "Opening…" : "Open the courtroom"}
            </Button>
            <span className="text-[0.78rem] text-tertiary">
              {visibility === "public"
                ? "Anyone in the lobby can take the other seat."
                : "Share the room code to invite one opponent."}
            </span>
          </div>
        </Card>
        </Reveal>

        {/* Open rooms */}
        <div className="flex flex-col gap-6">
          <Reveal variant="up" delay={160}>
          <Card className="flex flex-col gap-4">
            <SectionHeading eyebrow="Join" title="Open moots" />
            {rooms === null ? (
              <p className="text-[0.82rem] text-tertiary">Looking for open seats…</p>
            ) : rooms.length === 0 ? (
              <EmptyState
                icon={<IconGavel className="size-6" />}
                title="No one is waiting"
                description="Open a moot on the left and it will appear here for others to join."
              />
            ) : (
              <ul className="flex flex-col gap-2.5">
                {rooms.map((room) => {
                  const host = room.participants[0];
                  const openSeat = room.openSeats[0];
                  return (
                    <li
                      key={room.id}
                      className="flex items-center gap-3 rounded-xl border border-hairline bg-[var(--surface-glass-subtle)] p-3.5"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[0.86rem] font-medium text-primary">
                          {room.topic.title}
                        </p>
                        <div className="mt-1 flex flex-wrap items-center gap-1.5">
                          <Badge>
                            <IconUser className="size-3" />
                            {host?.name ?? "Counsel"}
                          </Badge>
                          {openSeat ? (
                            <Badge tone="accent">Needs {LIVE_SIDE_SHORT[openSeat]}</Badge>
                          ) : null}
                          <span className="text-[0.7rem] text-tertiary">
                            {formatDateTime(room.createdAt)}
                          </span>
                        </div>
                      </div>
                      <Button
                        size="sm"
                        variant="secondary"
                        disabled={!openSeat || joiningId === room.id || !name.trim()}
                        onClick={() => openSeat && void joinRoom(room.id, openSeat)}
                      >
                        {joiningId === room.id ? "Joining…" : "Join"}
                        <IconArrowRight className="size-3.5" />
                      </Button>
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>
          </Reveal>

          <Reveal variant="up" delay={240}>
          <Card className="flex flex-col gap-4">
            <SectionHeading eyebrow="Invite" title="Have a room code?" />
            <Field label="Room code" htmlFor="live-code">
              <TextInput
                id="live-code"
                value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase())}
                placeholder="e.g. XK4P2A"
                maxLength={8}
                className="tracking-[0.2em]"
              />
            </Field>
            <Button
              variant="secondary"
              onClick={() => void joinByCode()}
              disabled={!code.trim() || !name.trim()}
            >
              <IconSparkle className="size-4" />
              Take the open seat
            </Button>
            <p className="text-[0.75rem] leading-relaxed text-tertiary">
              The bench is AI in every moot. Both counsel argue opposite sides; the bench opens the
              session, presses points when asked, and delivers the ruling.
            </p>
          </Card>
          </Reveal>
        </div>
      </div>
    </div>
  );
}
