"use client";

import type { LiveSignal } from "@/lib/types";

/**
 * One WebRTC peer for a live 1v1 moot.
 *
 * Two counsel and no server media: the browsers connect directly and the only
 * thing that passes through Benchroom is the signalling (offers, answers and
 * ICE candidates), which the room poll relays. This uses the "perfect
 * negotiation" pattern so the two sides can safely send offers at the same time
 * — the polite peer yields, the impolite one ignores the colliding offer.
 *
 * STUN is provided by Google's public servers, which is enough for the common
 * case. No TURN server is configured, so a pair behind very restrictive NATs
 * may fail to connect; the room still works over text when that happens.
 */

export interface PeerSignalInput {
  toId: string | null;
  kind: LiveSignal["kind"];
  payload: unknown;
}

export interface LivePeerOptions {
  /** This seat's participant id. */
  selfId: string;
  /** The other seat's participant id. */
  peerId: string;
  /** The polite peer yields on an offer collision. Must be the opposite of the other side. */
  polite: boolean;
  /** Our local camera/mic, if the browser gave us any. */
  localStream: MediaStream | null;
  sendSignal: (signal: PeerSignalInput) => void;
  onRemoteStream: (stream: MediaStream) => void;
  onState: (state: RTCPeerConnectionState) => void;
}

const ICE_SERVERS: RTCIceServer[] = [
  { urls: ["stun:stun.l.google.com:19302", "stun:stun1.l.google.com:19302"] },
];

export class LivePeer {
  private pc: RTCPeerConnection | null = null;
  private readonly polite: boolean;
  private readonly selfId: string;
  private readonly peerId: string;
  private readonly sendSignal: (signal: PeerSignalInput) => void;
  private readonly onRemoteStream: (stream: MediaStream) => void;
  private readonly onState: (state: RTCPeerConnectionState) => void;

  private makingOffer = false;
  private ignoreOffer = false;
  private closed = false;
  /** ICE candidates that arrived before we had a remote description. */
  private pending: RTCIceCandidateInit[] = [];

  constructor(opts: LivePeerOptions) {
    this.polite = opts.polite;
    this.selfId = opts.selfId;
    this.peerId = opts.peerId;
    this.sendSignal = opts.sendSignal;
    this.onRemoteStream = opts.onRemoteStream;
    this.onState = opts.onState;

    if (typeof window === "undefined" || typeof RTCPeerConnection === "undefined") return;

    const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });
    this.pc = pc;

    if (opts.localStream) {
      for (const track of opts.localStream.getTracks()) pc.addTrack(track, opts.localStream);
    } else {
      // We still want to receive the other side even with no camera or mic.
      pc.addTransceiver("audio", { direction: "recvonly" });
      pc.addTransceiver("video", { direction: "recvonly" });
    }

    pc.ontrack = (event) => {
      const stream = event.streams[0];
      if (stream) this.onRemoteStream(stream);
    };

    pc.onicecandidate = ({ candidate }) => {
      if (candidate && !this.closed) {
        this.sendSignal({ toId: this.peerId, kind: "ice", payload: candidate.toJSON() });
      }
    };

    pc.onnegotiationneeded = async () => {
      if (this.closed || !this.pc) return;
      try {
        this.makingOffer = true;
        await this.pc.setLocalDescription();
        if (this.pc.localDescription) {
          this.sendSignal({ toId: this.peerId, kind: "offer", payload: this.pc.localDescription.toJSON() });
        }
      } catch {
        /* a later negotiation attempt will retry */
      } finally {
        this.makingOffer = false;
      }
    };

    pc.onconnectionstatechange = () => {
      if (this.pc) this.onState(this.pc.connectionState);
    };
  }

  get connectionState(): RTCPeerConnectionState {
    return this.pc?.connectionState ?? "closed";
  }

  async handleSignal(signal: LiveSignal): Promise<void> {
    const pc = this.pc;
    if (!pc || this.closed) return;

    if (signal.kind === "bye") {
      this.close();
      return;
    }

    try {
      if (signal.kind === "offer" || signal.kind === "answer") {
        const description = signal.payload as RTCSessionDescriptionInit;
        const collision =
          description.type === "offer" &&
          (this.makingOffer || pc.signalingState !== "stable");
        this.ignoreOffer = !this.polite && collision;
        if (this.ignoreOffer) return;

        await pc.setRemoteDescription(description);
        await this.flushPending();

        if (description.type === "offer") {
          await pc.setLocalDescription();
          if (pc.localDescription) {
            this.sendSignal({ toId: this.peerId, kind: "answer", payload: pc.localDescription.toJSON() });
          }
        }
      } else if (signal.kind === "ice") {
        const candidate = signal.payload as RTCIceCandidateInit | null;
        if (!candidate) return;
        if (!pc.remoteDescription) {
          this.pending.push(candidate);
          return;
        }
        try {
          await pc.addIceCandidate(candidate);
        } catch (err) {
          if (!this.ignoreOffer) throw err;
        }
      }
    } catch {
      /* tolerate a malformed or out-of-order signal */
    }
  }

  private async flushPending(): Promise<void> {
    const pc = this.pc;
    if (!pc || !pc.remoteDescription) return;
    const queued = this.pending;
    this.pending = [];
    for (const candidate of queued) {
      try {
        await pc.addIceCandidate(candidate);
      } catch {
        /* ignore a candidate that no longer applies */
      }
    }
  }

  close(): void {
    if (this.closed) return;
    this.closed = true;
    this.pending = [];
    try {
      this.pc?.close();
    } catch {
      /* already closed */
    }
    this.pc = null;
  }

  /** Tells the peer we are leaving before tearing the connection down. */
  sayBye(): void {
    if (!this.closed) this.sendSignal({ toId: this.peerId, kind: "bye", payload: null });
    this.close();
  }

  /** Kept for symmetry with `selfId`; useful in logs. */
  get selfParticipantId(): string {
    return this.selfId;
  }
}
