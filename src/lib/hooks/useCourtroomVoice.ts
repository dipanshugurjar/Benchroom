"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/**
 * Browser speech capture for the courtroom.
 *
 * Uses the Web Speech API for recognition and SpeechSynthesis for playback —
 * both run on the device, so no audio is uploaded by Benchroom. The hook also
 * opens a short-lived microphone stream purely to drive the live waveform; that
 * stream is stopped as soon as listening stops.
 *
 * Turn detection: recognition runs continuously, final and interim results
 * accumulate, and a short silence window (~1.2s) ends the practitioner's turn —
 * so a submission is captured and sent the moment they stop speaking, with no
 * button to press. Speech is paused while the AI is speaking so the microphone
 * does not transcribe the AI's own voice; the practitioner can interrupt
 * explicitly, which clears playback and resumes listening immediately.
 *
 * Playback is delivered sentence by sentence rather than as one flat block: each
 * segment gets its own pace and pitch (questions lift, emphatic clauses slow a
 * touch) with a short breath between them, which is what makes the bench sound
 * like a person speaking instead of a screen reader.
 */

interface RecognitionResultLike {
  readonly isFinal: boolean;
  readonly length: number;
  readonly 0: { transcript: string; confidence: number };
}

interface RecognitionEventLike {
  readonly resultIndex: number;
  readonly results: { readonly length: number; readonly [index: number]: RecognitionResultLike };
}

interface RecognitionErrorLike {
  error: string;
}

interface RecognitionLike {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  maxAlternatives: number;
  start: () => void;
  stop: () => void;
  abort: () => void;
  onresult: ((event: RecognitionEventLike) => void) | null;
  onerror: ((event: RecognitionErrorLike) => void) | null;
  onend: (() => void) | null;
  onstart: (() => void) | null;
}

type RecognitionCtor = new () => RecognitionLike;

type SpeechWindow = Window & {
  SpeechRecognition?: RecognitionCtor;
  webkitSpeechRecognition?: RecognitionCtor;
};

export const SILENCE_WINDOW_MS = 1200;

/** Playback pace. A touch above the browser default, which reads as sluggish. */
export const DEFAULT_SPEECH_RATE = 1.1;

/**
 * On-device voice tiers. The best-sounding system voices are the downloadable
 * "Enhanced"/"Premium" (macOS), "Neural"/"Natural" (Windows/Chrome) and Google
 * voices; the "compact" variants are the thin, mechanical ones a device often
 * defaults to, so they are demoted whenever a richer voice exists.
 */
const TOP_QUALITY_VOICE = /premium|enhanced|neural|natural|siri/i;
const GOOD_VOICE =
  /google|samantha|daniel|karen|moira|tessa|serena|rishi|veena|lekha|heera|ravi|ava|allison|tom|nicky|aaron|joanna|matthew|aria|jenny|guy|libby|sonia|ryan/i;
/** macOS ships novelty voices (Zarvox, Bubbles…) that read as a joke, never a bench. */
const DISCOURAGED_VOICE =
  /espeak|robot|albert|fred|zarvox|bells|boing|bubbles|cellos|jester|junior|organ|superstar|trinoids|whisper|wobble|bahh|good news|bad news|kathy|ralph|hysterical|bruce|agnes|princess|deranged/i;
/** The thin, mechanical variants to avoid when a richer voice is installed. */
const COMPACT_VOICE = /compact|eloquence/i;

/** Ranking used to pick a sensible, human-sounding default on this device. */
function scoreVoice(voice: SpeechSynthesisVoice): number {
  const lang = voice.lang.toLowerCase();
  const name = voice.name.toLowerCase();
  let score = 0;
  if (lang.startsWith("en-in")) score += 46;
  else if (lang.startsWith("en-gb")) score += 44;
  else if (lang.startsWith("en-au")) score += 42;
  else if (lang.startsWith("en")) score += 38;
  if (TOP_QUALITY_VOICE.test(name)) score += 60;
  if (GOOD_VOICE.test(name)) score += 22;
  if (COMPACT_VOICE.test(name)) score -= 45;
  if (DISCOURAGED_VOICE.test(name)) score -= 60;
  // Cloud-backed voices (Google's) generally sound smoother than local ones.
  if (!voice.localService) score += 4;
  if (voice.default) score += 2;
  return score;
}

function pickBestVoice(voices: SpeechSynthesisVoice[]): SpeechSynthesisVoice | null {
  let best: SpeechSynthesisVoice | null = null;
  let bestScore = -Infinity;
  for (const voice of voices) {
    const score = scoreVoice(voice);
    if (score > bestScore) {
      bestScore = score;
      best = voice;
    }
  }
  return best;
}

/* -------------------------------------------------------------------- */
/* Prosody — turning a paragraph into something a person would say        */
/* -------------------------------------------------------------------- */

export interface SpeechSegment {
  text: string;
  rate: number;
  pitch: number;
  /** Natural breath to leave before the next segment. */
  pauseAfterMs: number;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/** Splits text into sentences, breaking very long ones at clause boundaries. */
export function splitForSpeech(text: string): string[] {
  const clean = text.replace(/\s+/g, " ").trim();
  if (!clean) return [];

  const sentences: string[] = [];
  let start = 0;
  for (let i = 0; i < clean.length; i += 1) {
    const ch = clean[i];
    if (ch !== "." && ch !== "!" && ch !== "?" && ch !== "\u2026") continue;
    const next = clean[i + 1];
    // Only end a sentence at a terminator followed by a break, not at "19.1".
    if (next !== undefined && next !== " ") continue;
    const piece = clean.slice(start, i + 1).trim();
    if (piece) sentences.push(piece);
    start = i + 1;
  }
  const tail = clean.slice(start).trim();
  if (tail) sentences.push(tail);

  const segments: string[] = [];
  for (const sentence of sentences.length ? sentences : [clean]) {
    if (sentence.length <= 110) {
      segments.push(sentence);
      continue;
    }
    let current = "";
    for (const clause of sentence.split(/(?<=[,;:]\s)|(?<=—\s)|(?<=–\s)/)) {
      if (current && `${current} ${clause}`.trim().length > 110) {
        segments.push(current.trim());
        current = clause;
      } else {
        current = `${current} ${clause}`;
      }
    }
    if (current.trim()) segments.push(current.trim());
  }
  return segments;
}

/** Gives each segment a delivery that follows the shape of the sentence. */
export function prosodyFor(
  segment: string,
  index: number,
  total: number,
  baseRate: number,
): SpeechSegment {
  const isQuestion = /\?\s*$/.test(segment);
  const isExclamation = /!\s*$/.test(segment);
  const hasEmphasis =
    /\b(never|must|only|cannot|no|not|however|nevertheless|indeed|surely|fatal|fails?|entirely)\b/i.test(
      segment,
    );

  let rate = baseRate;
  let pitch = 1;

  if (isQuestion) pitch = 1.08;
  if (isExclamation) {
    pitch = 1.1;
    rate = baseRate * 1.05;
  }
  if (hasEmphasis) {
    pitch -= 0.03;
    rate *= 0.98;
  }
  if (index === total - 1 && total > 1) rate *= 0.97;

  // A faint drift so successive sentences are not metronomic.
  pitch += ((index % 3) - 1) * 0.02;

  const commaBreaks = (segment.match(/[,;:—–]/g) ?? []).length;
  const pauseAfterMs =
    (isQuestion ? 320 : isExclamation ? 280 : 230) + Math.min(commaBreaks, 3) * 35;

  return {
    text: segment,
    rate: clamp(rate, 0.7, 1.6),
    pitch: clamp(pitch, 0.6, 1.6),
    pauseAfterMs,
  };
}

export interface UtteranceEvent {
  text: string;
  /** First speech activity to last speech activity in this turn. */
  durationMs: number;
  /** Longest silence observed inside the turn, capped at the turn-end window. */
  maxPauseMs: number;
}

export interface VoiceDevice {
  deviceId: string;
  label: string;
}

export interface CourtroomVoice {
  supported: boolean;
  listening: boolean;
  speaking: boolean;
  /** True once any utterance has actually begun playing on this device. */
  hasSpoken: boolean;
  interim: string;
  level: number;
  error: string | null;
  devices: VoiceDevice[];
  deviceId: string | null;
  setDeviceId: (id: string) => void;
  /** Voices installed on this device, for the playback picker. */
  voices: { uri: string; label: string }[];
  voiceURI: string | null;
  setVoiceURI: (uri: string) => void;
  /** Friendly name of the voice currently used for playback. */
  voiceName: string | null;
  /** Playback rate (1 = the browser default, which reads as slow). */
  rate: number;
  setRate: (rate: number) => void;
  interrupt: () => void;
  /** Must be called from a user gesture; unlocks audio on mobile Safari. */
  unlock: () => void;
  speak: (text: string, onDone?: () => void) => void;
  stopSpeaking: () => void;
  finalizeNow: () => void;
}

function recognitionCtor(): RecognitionCtor | null {
  if (typeof window === "undefined") return null;
  const w = window as SpeechWindow;
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

export function useCourtroomVoice({
  active,
  paused,
  onUtterance,
}: {
  /** The practitioner wants the microphone on and the session is running. */
  active: boolean;
  /** Temporarily hold recognition — the AI is speaking, or the session is paused. */
  paused: boolean;
  onUtterance: (event: UtteranceEvent) => void;
}): CourtroomVoice {
  const [supported, setSupported] = useState(false);
  const [listening, setListening] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  /** True once any utterance has actually begun playing on this device. */
  const [hasSpoken, setHasSpoken] = useState(false);
  const [interim, setInterim] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [level, setLevel] = useState(0);
  const [devices, setDevices] = useState<VoiceDevice[]>([]);
  const [deviceId, setDeviceId] = useState<string | null>(null);
  const [voices, setVoices] = useState<{ uri: string; label: string }[]>([]);
  const [voiceURI, setVoiceURI] = useState<string | null>(null);
  const [rate, setRate] = useState(DEFAULT_SPEECH_RATE);

  const recognitionRef = useRef<RecognitionLike | null>(null);
  const shouldListenRef = useRef(false);
  const bufferRef = useRef("");
  const interimRef = useRef("");
  const silenceRef = useRef<number | null>(null);
  const utteranceStartRef = useRef<number | null>(null);
  const lastActivityRef = useRef<number | null>(null);
  const maxPauseRef = useRef(0);
  const onUtteranceRef = useRef(onUtterance);
  const utteranceRef = useRef<SpeechSynthesisUtterance | null>(null);
  const guardRef = useRef<number | null>(null);
  const pauseRef = useRef<number | null>(null);
  /** Bumped on every new utterance or interruption to abandon stale sequences. */
  const seqRef = useRef(0);
  /** Set once the synthesiser has been started from a user gesture. */
  const unlockedRef = useRef(false);
  const voiceURIRef = useRef<string | null>(null);
  const rateRef = useRef(DEFAULT_SPEECH_RATE);

  const audioContextRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);

  useEffect(() => {
    onUtteranceRef.current = onUtterance;
  }, [onUtterance]);

  useEffect(() => {
    voiceURIRef.current = voiceURI;
  }, [voiceURI]);

  useEffect(() => {
    rateRef.current = rate;
  }, [rate]);

  useEffect(() => {
    setSupported(Boolean(recognitionCtor() && typeof window !== "undefined" && "speechSynthesis" in window));
  }, []);

  /* ---------------------------------------------------------------- */
  /* Playback voices                                                   */
  /* ---------------------------------------------------------------- */

  useEffect(() => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    const synth = window.speechSynthesis;
    const load = () => {
      const list = synth.getVoices();
      if (!list.length) return;
      setVoices(list.map((v) => ({ uri: v.voiceURI, label: `${v.name} · ${v.lang}` })));
      setVoiceURI((current) => {
        if (current && list.some((v) => v.voiceURI === current)) return current;
        const best = pickBestVoice(list);
        return best ? best.voiceURI : current;
      });
    };
    load();
    synth.addEventListener?.("voiceschanged", load);
    return () => synth.removeEventListener?.("voiceschanged", load);
  }, []);

  /* ---------------------------------------------------------------- */
  /* Playback unlock                                                   */
  /* ---------------------------------------------------------------- */

  /**
   * Mobile Safari (and some Android browsers) will not speak until the
   * synthesiser has been started once from a real user gesture, and it only
   * populates getVoices() after that first start. Priming with a silent
   * utterance on the first interaction satisfies both — and because it runs
   * inside the gesture, the browser allows it.
   */
  const unlock = useCallback(() => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    const synth = window.speechSynthesis;
    try {
      synth.resume(); // a prior cancel() can leave mobile Safari stuck paused
    } catch {
      /* not paused */
    }
    if (unlockedRef.current) return;
    unlockedRef.current = true;
    try {
      const prime = new SpeechSynthesisUtterance(" ");
      prime.volume = 0;
      prime.rate = 1;
      synth.speak(prime);
    } catch {
      /* the synthesiser refused the priming utterance */
    }
    // The voice list is only reliable after that first utterance.
    window.setTimeout(() => {
      const list = synth.getVoices();
      if (!list.length) return;
      setVoices(list.map((v) => ({ uri: v.voiceURI, label: `${v.name} · ${v.lang}` })));
      setVoiceURI((current) => {
        if (current && list.some((v) => v.voiceURI === current)) return current;
        const best = pickBestVoice(list);
        return best ? best.voiceURI : current;
      });
    }, 150);
  }, []);

  useEffect(() => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    const handler = () => unlock();
    window.addEventListener("pointerdown", handler, true);
    window.addEventListener("touchend", handler, true);
    window.addEventListener("keydown", handler, true);
    return () => {
      window.removeEventListener("pointerdown", handler, true);
      window.removeEventListener("touchend", handler, true);
      window.removeEventListener("keydown", handler, true);
    };
  }, [unlock]);

  /* ---------------------------------------------------------------- */
  /* Turn finalisation                                                 */
  /* ---------------------------------------------------------------- */

  const clearSilence = useCallback(() => {
    if (silenceRef.current !== null) {
      window.clearTimeout(silenceRef.current);
      silenceRef.current = null;
    }
  }, []);

  const flush = useCallback(() => {
    // Include the trailing interim result: if the recogniser has not finalised
    // the last phrase yet, discard nothing the practitioner actually said.
    const text = `${bufferRef.current} ${interimRef.current}`.trim();
    const start = utteranceStartRef.current;
    const end = lastActivityRef.current;
    bufferRef.current = "";
    interimRef.current = "";
    utteranceStartRef.current = null;
    lastActivityRef.current = null;
    const maxPause = maxPauseRef.current;
    maxPauseRef.current = 0;
    setInterim("");
    if (!text) return;
    onUtteranceRef.current({
      text,
      durationMs: start !== null && end !== null ? Math.max(0, end - start) : 0,
      maxPauseMs: maxPause,
    });
  }, []);

  const armSilence = useCallback(() => {
    clearSilence();
    silenceRef.current = window.setTimeout(() => {
      silenceRef.current = null;
      flush();
    }, SILENCE_WINDOW_MS);
  }, [clearSilence, flush]);

  /* ---------------------------------------------------------------- */
  /* Recognition lifecycle                                             */
  /* ---------------------------------------------------------------- */

  const stopRecognition = useCallback(() => {
    shouldListenRef.current = false;
    clearSilence();
    const rec = recognitionRef.current;
    recognitionRef.current = null;
    if (rec) {
      rec.onresult = null;
      rec.onerror = null;
      rec.onend = null;
      try {
        rec.abort();
      } catch {
        /* already stopped */
      }
    }
    setListening(false);
  }, [clearSilence]);

  const startRecognition = useCallback(() => {
    const Ctor = recognitionCtor();
    if (!Ctor || recognitionRef.current) return;

    const rec = new Ctor();
    rec.continuous = true;
    rec.interimResults = true;
    rec.maxAlternatives = 1;
    rec.lang = "en-IN";

    rec.onstart = () => setListening(true);

    rec.onresult = (event) => {
      let interimText = "";
      let sawFinal = false;
      for (let i = event.resultIndex; i < event.results.length; i += 1) {
        const result = event.results[i];
        if (!result) continue;
        const transcript = result[0]?.transcript ?? "";
        if (result.isFinal) {
          bufferRef.current = `${bufferRef.current}${transcript} `;
          sawFinal = true;
        } else {
          interimText += transcript;
        }
      }

      const now = performance.now();
      if (utteranceStartRef.current === null) {
        utteranceStartRef.current = now;
      } else if (lastActivityRef.current !== null) {
        const gap = now - lastActivityRef.current;
        maxPauseRef.current = Math.min(SILENCE_WINDOW_MS, Math.max(maxPauseRef.current, gap));
      }
      lastActivityRef.current = now;

      interimRef.current = interimText;
      setInterim(interimText);
      armSilence();
      void sawFinal;
    };

    rec.onerror = (event) => {
      if (event.error === "no-speech" || event.error === "aborted") return;
      if (event.error === "not-allowed" || event.error === "service-not-allowed") {
        setError("Microphone access was blocked. Allow it in your browser, or type instead.");
        shouldListenRef.current = false;
        return;
      }
      setError("Speech recognition reported a problem. You can keep typing instead.");
    };

    rec.onend = () => {
      setListening(false);
      recognitionRef.current = null;
      if (shouldListenRef.current && active && !paused) {
        // Browsers end recognition on their own after silence; restart quietly.
        window.setTimeout(() => {
          if (shouldListenRef.current && !recognitionRef.current) {
            try {
              startRecognition();
            } catch {
              /* the next effect pass will retry */
            }
          }
        }, 120);
      }
    };

    recognitionRef.current = rec;
    shouldListenRef.current = true;
    try {
      rec.start();
      setError(null);
    } catch {
      recognitionRef.current = null;
      shouldListenRef.current = false;
    }
  }, [active, paused, armSilence]);

  useEffect(() => {
    if (active && !paused) {
      startRecognition();
    } else {
      flush();
      stopRecognition();
    }
    return () => {
      /* handled by the next pass or unmount */
    };
  }, [active, paused, startRecognition, stopRecognition, flush]);

  /* ---------------------------------------------------------------- */
  /* Microphone level (waveform)                                       */
  /* ---------------------------------------------------------------- */

  useEffect(() => {
    const wants = active && !paused && typeof navigator !== "undefined" && !!navigator.mediaDevices?.getUserMedia;
    if (!wants) {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
      analyserRef.current = null;
      audioContextRef.current?.close().catch(() => {});
      audioContextRef.current = null;
      streamRef.current?.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
      setLevel(0);
      return;
    }

    let cancelled = false;
    let flatten = 0;

    const setup = async () => {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: deviceId ? { deviceId: { exact: deviceId } } : true,
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;

        const AudioCtx =
          window.AudioContext ??
          (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!AudioCtx) return;
        const ctx = new AudioCtx();
        audioContextRef.current = ctx;
        const source = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 512;
        analyser.smoothingTimeConstant = 0.75;
        source.connect(analyser);
        analyserRef.current = analyser;

        const data = new Uint8Array(analyser.frequencyBinCount);
        const tick = () => {
          const node = analyserRef.current;
          if (!node) return;
          node.getByteFrequencyData(data);
          let sum = 0;
          for (let i = 0; i < data.length; i += 1) sum += data[i] * data[i];
          const rms = Math.sqrt(sum / data.length) / 255;
          setLevel(Math.min(1, rms * 2.6));
          rafRef.current = requestAnimationFrame(tick);
        };
        rafRef.current = requestAnimationFrame(tick);
      } catch {
        if (!cancelled) setError("Benchroom could not reach your microphone. You can type instead.");
      }
    };

    void setup();

    return () => {
      cancelled = true;
      flatten += 1;
      void flatten;
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
      analyserRef.current = null;
      audioContextRef.current?.close().catch(() => {});
      audioContextRef.current = null;
      streamRef.current?.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
      setLevel(0);
    };
  }, [active, paused, deviceId]);

  /* ---------------------------------------------------------------- */
  /* Input devices                                                     */
  /* ---------------------------------------------------------------- */

  const refreshDevices = useCallback(async () => {
    if (typeof navigator === "undefined" || !navigator.mediaDevices?.enumerateDevices) return;
    try {
      const all = await navigator.mediaDevices.enumerateDevices();
      const mics = all
        .filter((d) => d.kind === "audioinput")
        .map((d, i) => ({ deviceId: d.deviceId, label: d.label || `Microphone ${i + 1}` }));
      setDevices(mics);
    } catch {
      /* device labels are unavailable until permission is granted */
    }
  }, []);

  useEffect(() => {
    void refreshDevices();
    if (typeof navigator === "undefined" || !navigator.mediaDevices) return;
    const onChange = () => void refreshDevices();
    navigator.mediaDevices.addEventListener?.("devicechange", onChange);
    return () => navigator.mediaDevices.removeEventListener?.("devicechange", onChange);
  }, [refreshDevices]);

  /* ---------------------------------------------------------------- */
  /* Speech output                                                     */
  /* ---------------------------------------------------------------- */

  const stopSpeaking = useCallback(() => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    seqRef.current += 1;
    if (guardRef.current !== null) {
      window.clearTimeout(guardRef.current);
      guardRef.current = null;
    }
    if (pauseRef.current !== null) {
      window.clearTimeout(pauseRef.current);
      pauseRef.current = null;
    }
    window.speechSynthesis.cancel();
    utteranceRef.current = null;
    setSpeaking(false);
  }, []);

  const speak = useCallback((text: string, onDone?: () => void) => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) {
      onDone?.();
      return;
    }
    const synth = window.speechSynthesis;
    synth.cancel();
    try {
      synth.resume(); // guard against the mobile "stuck paused" state
    } catch {
      /* not paused */
    }
    if (guardRef.current !== null) {
      window.clearTimeout(guardRef.current);
      guardRef.current = null;
    }
    if (pauseRef.current !== null) {
      window.clearTimeout(pauseRef.current);
      pauseRef.current = null;
    }

    const segments = splitForSpeech(text).map((s, i, all) =>
      prosodyFor(s, i, all.length, rateRef.current),
    );

    seqRef.current += 1;
    const seq = seqRef.current;

    let started = false;
    let finished = false;
    const finish = () => {
      if (finished) return;
      finished = true;
      if (guardRef.current !== null) {
        window.clearTimeout(guardRef.current);
        guardRef.current = null;
      }
      if (pauseRef.current !== null) {
        window.clearTimeout(pauseRef.current);
        pauseRef.current = null;
      }
      setSpeaking(false);
      utteranceRef.current = null;
      onDone?.();
    };

    // Some browsers silently refuse to speak before a user gesture. If playback
    // never begins, release the turn instead of holding the microphone hostage.
    guardRef.current = window.setTimeout(() => {
      if (!started) finish();
    }, 3000);

    let index = 0;
    const speakNext = () => {
      if (seq !== seqRef.current || finished) return;
      const segment = segments[index];
      if (!segment) {
        finish();
        return;
      }

      const utterance = new SpeechSynthesisUtterance(segment.text);
      const list = synth.getVoices();
      const chosen =
        list.find((v) => v.voiceURI === voiceURIRef.current) ?? pickBestVoice(list);
      if (chosen) {
        utterance.voice = chosen;
        utterance.lang = chosen.lang;
      } else {
        utterance.lang = "en-IN";
      }
      utterance.rate = segment.rate;
      utterance.pitch = segment.pitch;
      utterance.volume = 1;

      const advance = () => {
        index += 1;
        if (index >= segments.length) {
          finish();
          return;
        }
        pauseRef.current = window.setTimeout(() => {
          pauseRef.current = null;
          speakNext();
        }, segment.pauseAfterMs);
      };

      utterance.onstart = () => {
        started = true;
        setSpeaking(true);
        setHasSpoken(true);
      };
      utterance.onend = () => {
        if (seq !== seqRef.current || finished) return;
        advance();
      };
      utterance.onerror = () => {
        if (seq !== seqRef.current || finished) return;
        // Skip a failed segment rather than abandoning the whole turn.
        advance();
      };

      utteranceRef.current = utterance;
      synth.speak(utterance);
    };

    // Mobile Safari can swallow an utterance queued in the same tick as
    // cancel(); let the speech queue settle before the first segment.
    window.setTimeout(speakNext, 0);
  }, []);

  useEffect(() => {
    return () => {
      seqRef.current += 1;
      if (guardRef.current !== null) window.clearTimeout(guardRef.current);
      if (pauseRef.current !== null) window.clearTimeout(pauseRef.current);
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
      stopRecognition();
    };
  }, [stopRecognition]);

  const voiceName = voices.find((v) => v.uri === voiceURI)?.label ?? null;

  return {
    supported,
    listening,
    speaking,
    hasSpoken,
    interim,
    level,
    error,
    devices,
    deviceId,
    setDeviceId,
    voices,
    voiceURI,
    setVoiceURI,
    voiceName,
    rate,
    setRate,
    interrupt: stopSpeaking,
    unlock,
    speak,
    stopSpeaking,
    finalizeNow: flush,
  };
}
