"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type {
  LiveMessage,
  LiveSeat,
  PublicLiveParticipant,
  PublicLiveRoom,
} from "@/lib/types";
import { LivePeer, type PeerSignalInput } from "@/lib/live/peer";

/**
 * Client state for a live 1v1 moot.
 *
 * One hook owns the whole room: it polls for room state, the transcript and
 * incoming WebRTC signals; it opens the local camera and microphone; and it
 * exposes the actions the room UI calls (file a submission, ask the bench,
 * deliver the ruling, leave). Presence is refreshed as a side effect of the
 * poll, so no separate heartbeat is needed.
 */

const POLL_MS = 1200;
const SEAT_PREFIX = "benchroom.live.seat.";

export function saveSeat(roomId: string, seat: LiveSeat): void {
  try {
    sessionStorage.setItem(SEAT_PREFIX + roomId, JSON.stringify(seat));
  } catch {
    /* storage unavailable (private mode) */
  }
}

export function loadSeat(roomId: string): LiveSeat | null {
  try {
    const raw = sessionStorage.getItem(SEAT_PREFIX + roomId);
    return raw ? (JSON.parse(raw) as LiveSeat) : null;
  } catch {
    return null;
  }
}

export function clearSeat(roomId: string): void {
  try {
    sessionStorage.removeItem(SEAT_PREFIX + roomId);
  } catch {
    /* ignore */
  }
}

interface PollPayload {
  room: PublicLiveRoom;
  messages: LiveMessage[];
  messageCursor: number;
  signals: (import("@/lib/types").LiveSignal)[];
  viewerId: string;
}

export interface LiveRoomApi {
  loading: boolean;
  error: string | null;
  room: PublicLiveRoom | null;
  messages: LiveMessage[];
  me: PublicLiveParticipant | null;
  peer: PublicLiveParticipant | null;
  bothPresent: boolean;

  localStream: MediaStream | null;
  remoteStream: MediaStream | null;
  mediaError: string | null;
  peerState: RTCPeerConnectionState | "idle";

  micOn: boolean;
  cameraOn: boolean;
  sending: boolean;
  judgeThinking: boolean;
  ending: boolean;

  toggleMic: () => void;
  toggleCamera: () => void;
  send: (text: string, kind?: "chat" | "submission") => Promise<void>;
  askBench: () => Promise<void>;
  deliverRuling: () => Promise<void>;
  leave: () => Promise<void>;
}

export function useLiveRoom(roomId: string, seat: LiveSeat | null): LiveRoomApi {
  const [room, setRoom] = useState<PublicLiveRoom | null>(null);
  const [messages, setMessages] = useState<LiveMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [mediaError, setMediaError] = useState<string | null>(null);
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [remoteStream, setRemoteStream] = useState<MediaStream | null>(null);
  const [mediaReady, setMediaReady] = useState(false);
  const [micOn, setMicOn] = useState(true);
  const [cameraOn, setCameraOn] = useState(true);
  const [peerState, setPeerState] = useState<RTCPeerConnectionState | "idle">("idle");
  const [sending, setSending] = useState(false);
  const [judgeThinking, setJudgeThinking] = useState(false);
  const [ending, setEnding] = useState(false);

  const lastSeqRef = useRef(0);
  const peerRef = useRef<LivePeer | null>(null);
  const peerIdRef = useRef<string | null>(null);
  const seatRef = useRef<LiveSeat | null>(seat);
  const aliveRef = useRef(true);
  /** Bumped to rebuild the peer after a failed connection or an opponent swap. */
  const [retryTick, setRetryTick] = useState(0);

  useEffect(() => {
    seatRef.current = seat;
  }, [seat]);

  useEffect(() => {
    aliveRef.current = true;
    return () => {
      aliveRef.current = false;
    };
  }, []);

  const signal = useCallback((input: PeerSignalInput) => {
    const current = seatRef.current;
    if (!current) return;
    void fetch(`/api/live/rooms/${roomId}/signal`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        participantId: current.participantId,
        secret: current.secret,
        toId: input.toId,
        kind: input.kind,
        payload: input.payload ?? null,
      }),
    }).catch(() => {
      /* signalling is best-effort; the next poll retries */
    });
  }, [roomId]);

  /* ---------------------------------------------------------------- */
  /* Polling                                                           */
  /* ---------------------------------------------------------------- */

  useEffect(() => {
    if (!seat) return;
    let stopped = false;
    let timer: ReturnType<typeof setTimeout> | null = null;

    const tick = async () => {
      const current = seatRef.current;
      if (!current) return;
      try {
        const params = new URLSearchParams({
          participantId: current.participantId,
          secret: current.secret,
          afterSeq: String(lastSeqRef.current),
        });
        const res = await fetch(`/api/live/rooms/${roomId}/poll?${params.toString()}`, {
          cache: "no-store",
        });
        if (res.status === 404) {
          if (aliveRef.current) setError("That moot room no longer exists.");
          return;
        }
        if (!res.ok) {
          if (res.status === 403) {
            if (aliveRef.current) setError("This seat is no longer yours. Rejoin from the lobby.");
            return;
          }
          throw new Error("poll failed");
        }
        const data = (await res.json()) as PollPayload;
        if (!aliveRef.current) return;
        setRoom(data.room);
        setMessages(data.messages);
        setError(null);
        for (const incoming of data.signals) {
          lastSeqRef.current = Math.max(lastSeqRef.current, incoming.seq);
          void peerRef.current?.handleSignal(incoming);
        }
      } catch {
        /* transient; try again on the next tick */
      } finally {
        if (!stopped && aliveRef.current) {
          setLoading(false);
          timer = setTimeout(tick, POLL_MS);
        }
      }
    };

    void tick();
    return () => {
      stopped = true;
      if (timer) clearTimeout(timer);
    };
  }, [roomId, seat]);

  /* ---------------------------------------------------------------- */
  /* Local media                                                       */
  /* ---------------------------------------------------------------- */

  useEffect(() => {
    if (!seat) return;
    let cancelled = false;
    const md = typeof navigator !== "undefined" ? navigator.mediaDevices : undefined;

    const request = async () => {
      if (!md?.getUserMedia) {
        setMediaError("This browser cannot reach a camera or microphone. You can still type.");
        setMediaReady(true);
        return;
      }
      try {
        const stream = await md.getUserMedia({ video: true, audio: true });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        setLocalStream(stream);
      } catch {
        try {
          const stream = await md.getUserMedia({ audio: true });
          if (cancelled) {
            stream.getTracks().forEach((t) => t.stop());
            return;
          }
          setLocalStream(stream);
          setCameraOn(false);
          setMediaError("The camera was unavailable, so only your microphone is on.");
        } catch {
          if (!cancelled) {
            setCameraOn(false);
            setMicOn(false);
            setMediaError("Camera and microphone were blocked. You can still read and type your submissions.");
          }
        }
      } finally {
        if (!cancelled) setMediaReady(true);
      }
    };

    void request();
    return () => {
      cancelled = true;
      setLocalStream((stream) => {
        stream?.getTracks().forEach((t) => t.stop());
        return null;
      });
    };
  }, [seat]);

  useEffect(() => {
    if (!localStream) return;
    for (const track of localStream.getAudioTracks()) track.enabled = micOn;
    for (const track of localStream.getVideoTracks()) track.enabled = cameraOn;
  }, [localStream, micOn, cameraOn]);

  /* ---------------------------------------------------------------- */
  /* Peer connection                                                   */
  /* ---------------------------------------------------------------- */

  const participants = room?.participants ?? [];
  const me = seat ? participants.find((p) => p.id === seat.participantId) ?? null : null;
  const peer = seat ? participants.find((p) => p.id !== seat.participantId) ?? null : null;
  const bothPresent = participants.length === 2;

  useEffect(() => {
    if (!seat || !peer || !bothPresent || !mediaReady) return;
    // Already connected to this opponent — nothing to rebuild.
    if (peerRef.current && peerIdRef.current === peer.id) return;
    // A different opponent (or the first connection): drop any stale peer.
    peerRef.current?.sayBye();
    peerRef.current = null;
    setRemoteStream(null);

    const instance = new LivePeer({
      selfId: seat.participantId,
      peerId: peer.id,
      // Deterministic and opposite on both sides: the higher id yields.
      polite: seat.participantId > peer.id,
      localStream,
      sendSignal: signal,
      onRemoteStream: setRemoteStream,
      onState: setPeerState,
    });
    peerRef.current = instance;
    peerIdRef.current = peer.id;
    setPeerState(instance.connectionState);
  }, [seat, peer, bothPresent, mediaReady, localStream, signal, retryTick]);

  /* If the direct link fails, rebuild it once the room state has settled. */
  useEffect(() => {
    if (peerState !== "failed") return;
    const timer = window.setTimeout(() => {
      peerRef.current?.close();
      peerRef.current = null;
      peerIdRef.current = null;
      setRemoteStream(null);
      setPeerState("idle");
      setRetryTick((n) => n + 1);
    }, 2500);
    return () => window.clearTimeout(timer);
  }, [peerState]);

  useEffect(() => {
    return () => {
      peerRef.current?.sayBye();
      peerRef.current = null;
      peerIdRef.current = null;
    };
  }, []);

  /* ---------------------------------------------------------------- */
  /* Actions                                                           */
  /* ---------------------------------------------------------------- */

  const patchSelf = useCallback(
    (patch: { micOn?: boolean; cameraOn?: boolean }) => {
      const current = seatRef.current;
      if (!current) return;
      void fetch(`/api/live/rooms/${roomId}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          participantId: current.participantId,
          secret: current.secret,
          ...patch,
        }),
      }).catch(() => {
        /* best-effort */
      });
    },
    [roomId],
  );

  const toggleMic = useCallback(() => {
    setMicOn((value) => {
      const next = !value;
      patchSelf({ micOn: next });
      return next;
    });
  }, [patchSelf]);

  const toggleCamera = useCallback(() => {
    setCameraOn((value) => {
      const next = !value;
      patchSelf({ cameraOn: next });
      return next;
    });
  }, [patchSelf]);

  const post = useCallback(
    async (path: string, body: Record<string, unknown>, flags?: { sending?: boolean; judge?: boolean }) => {
      const current = seatRef.current;
      if (!current) return;
      if (flags?.sending) setSending(true);
      if (flags?.judge) setJudgeThinking(true);
      try {
        await fetch(`/api/live/rooms/${roomId}/${path}`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ participantId: current.participantId, secret: current.secret, ...body }),
        });
      } catch {
        /* surfaced through the next poll */
      } finally {
        if (flags?.sending) setSending(false);
        if (flags?.judge) setJudgeThinking(false);
      }
    },
    [roomId],
  );

  const send = useCallback(
    async (text: string, kind: "chat" | "submission" = "submission") => {
      const trimmed = text.trim();
      if (!trimmed) return;
      await post("message", { text: trimmed, kind }, { sending: true });
    },
    [post],
  );

  const askBench = useCallback(async () => {
    await post("judge", {}, { judge: true });
  }, [post]);

  const deliverRuling = useCallback(async () => {
    setEnding(true);
    try {
      await post("ruling", {});
    } finally {
      setEnding(false);
    }
  }, [post]);

  const leave = useCallback(async () => {
    const current = seatRef.current;
    peerRef.current?.sayBye();
    peerRef.current = null;
    peerIdRef.current = null;
    if (current) {
      try {
        await fetch(`/api/live/rooms/${roomId}`, {
          method: "DELETE",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ participantId: current.participantId, secret: current.secret }),
        });
      } catch {
        /* leaving anyway */
      }
    }
    clearSeat(roomId);
  }, [roomId]);

  return {
    loading,
    error,
    room,
    messages,
    me,
    peer,
    bothPresent,
    localStream,
    remoteStream,
    mediaError,
    peerState,
    micOn,
    cameraOn,
    sending,
    judgeThinking,
    ending,
    toggleMic,
    toggleCamera,
    send,
    askBench,
    deliverRuling,
    leave,
  };
}
