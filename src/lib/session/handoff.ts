import type { Scorecard, Turn } from "../types";

/**
 * Guest sessions are never persisted, so the scorecard and transcript are handed
 * to the results page through this browser session only. Nothing here touches
 * the network or long-lived storage, and the data is cleared when the tab closes.
 */

export const GUEST_SCORECARD_KEY = "benchroom:guest-scorecard";
export const GUEST_TRANSCRIPT_KEY = "benchroom:guest-transcript";
export const GUEST_META_KEY = "benchroom:guest-meta";

/**
 * A guest scorecard is the evaluation payload, which is a full scorecard minus
 * the three fields only a stored session can carry.
 */
export type HandoffScorecard = Omit<Scorecard, "id" | "createdAt" | "userId">;

export interface HandoffMeta {
  slug: string;
  title: string;
  shortTitle: string;
  citation: string;
}

export function stashGuestResult(
  scorecard: HandoffScorecard,
  transcript: Turn[],
  meta: HandoffMeta,
) {
  try {
    window.sessionStorage.setItem(GUEST_SCORECARD_KEY, JSON.stringify(scorecard));
    window.sessionStorage.setItem(GUEST_TRANSCRIPT_KEY, JSON.stringify(transcript));
    window.sessionStorage.setItem(GUEST_META_KEY, JSON.stringify(meta));
  } catch {
    /* storage can be unavailable in private modes; the scorecard is still shown once */
  }
}

export function readGuestResult(): {
  scorecard: HandoffScorecard;
  transcript: Turn[];
  meta: HandoffMeta | null;
} | null {
  try {
    const raw = window.sessionStorage.getItem(GUEST_SCORECARD_KEY);
    if (!raw) return null;
    const scorecard = JSON.parse(raw) as HandoffScorecard;
    const transcriptRaw = window.sessionStorage.getItem(GUEST_TRANSCRIPT_KEY);
    const metaRaw = window.sessionStorage.getItem(GUEST_META_KEY);
    return {
      scorecard,
      transcript: transcriptRaw ? (JSON.parse(transcriptRaw) as Turn[]) : [],
      meta: metaRaw ? (JSON.parse(metaRaw) as HandoffMeta) : null,
    };
  } catch {
    return null;
  }
}

export function clearGuestResult() {
  try {
    window.sessionStorage.removeItem(GUEST_SCORECARD_KEY);
    window.sessionStorage.removeItem(GUEST_TRANSCRIPT_KEY);
    window.sessionStorage.removeItem(GUEST_META_KEY);
  } catch {
    /* nothing to clear */
  }
}
