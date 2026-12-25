import type {
  CaseSnapshot,
  MootCase,
  MootSession,
  MootSessionConfig,
  PresentationMetrics,
  SpeakerKind,
  Turn,
} from "../types";
import { MODE_LABELS } from "../types";
import { describeProvider, getProvider } from "../ai/provider";
import { runOpening, runTurn, speakerFor, type TurnConfig } from "../ai/orchestrate";
import { evaluateSession, type EvaluationResult } from "../ai/evaluate";
import { requireCase } from "../cases";
import {
  appendTurn,
  createMootSession,
  getMootSession,
  listTurns,
  saveScorecard,
  updateMootSession,
} from "../db/repo";

/**
 * Session runtime.
 *
 * Shared by the persisted (signed-in) path and the stateless (guest) path so
 * the courtroom behaves identically either way. Persisted sessions are the
 * source of truth for their own transcript; guest sessions carry their history
 * in the request and are never written to storage.
 */

export function caseSnapshotFrom(mootCase: MootCase): CaseSnapshot {
  return {
    title: mootCase.title,
    citation: mootCase.citation,
    year: mootCase.year,
    issues: mootCase.issues.map((i) => ({ id: i.id, text: i.text })),
    verificationStatus: mootCase.verification.status,
  };
}

export function asTurnConfig(config: MootSessionConfig): TurnConfig {
  return {
    userRole: config.userRole,
    aiRole: config.aiRole,
    difficulty: config.difficulty,
    hideJudgment: config.hideJudgment,
    durationMinutes: config.durationMinutes,
  };
}

function turnOmit(args: {
  sessionId: string;
  index: number;
  role: Turn["role"];
  speaker: SpeakerKind;
  speakerLabel: string;
  text: string;
  mode: Turn["mode"];
  citations?: { label: string; url: string }[];
  uncertainty?: string | null;
}): Omit<Turn, "id" | "createdAt"> {
  return {
    sessionId: args.sessionId,
    index: args.index,
    role: args.role,
    speaker: args.speaker,
    speakerLabel: args.speakerLabel,
    text: args.text,
    mode: args.mode,
    citations: args.citations ?? [],
    uncertainty: args.uncertainty ?? undefined,
  };
}

/* ------------------------------------------------------------------ */
/* Persisted sessions                                                  */
/* ------------------------------------------------------------------ */

export interface StartSessionResult {
  session: MootSession;
  turns: Turn[];
  notice?: string;
}

export async function startSession(
  userId: string,
  config: MootSessionConfig,
): Promise<StartSessionResult> {
  const mootCase = requireCase(config.caseSlug);
  const provider = describeProvider();

  const session = await createMootSession({
    userId,
    config,
    caseSnapshot: caseSnapshotFrom(mootCase),
    status: "active",
    engine: provider.engine,
    providerLabel: provider.engine === "live" ? `${provider.label} · ${provider.model}` : provider.label,
    startedAt: new Date().toISOString(),
    elapsedSeconds: 0,
    coveredIssueIds: [],
    notes: "",
  });

  const opening = await runOpening({ mootCase, config: asTurnConfig(config) });
  const ai = speakerFor(config.aiRole);

  const turn = await appendTurn(
    turnOmit({
      sessionId: session.id,
      index: 0,
      role: "assistant",
      speaker: ai.speaker,
      speakerLabel: ai.label,
      text: opening.say,
      mode: "system",
      citations: opening.citations,
      uncertainty: opening.uncertainty,
    }),
  );

  const notice = opening.notice;
  const updated = await updateMootSession(session.id, { engine: opening.engine });

  return { session: updated ?? session, turns: [turn], notice };
}

export interface AdvanceResult {
  userTurn: Turn;
  aiTurn: Turn;
  coveredIssueIds: string[];
  notice?: string;
}

export async function advanceSession(
  userId: string,
  sessionId: string,
  userText: string,
  mode: "text" | "voice",
): Promise<AdvanceResult | null> {
  const session = await getMootSession(sessionId);
  if (!session || session.userId !== userId) return null;

  const mootCase = requireCase(session.config.caseSlug);
  const history = await listTurns(sessionId);

  const userTurn = await appendTurn(
    turnOmit({
      sessionId,
      index: history.length,
      role: "user",
      speaker: "user",
      speakerLabel: "You",
      text: userText,
      mode,
    }),
  );

  const result = await runTurn({
    mootCase,
    config: asTurnConfig(session.config),
    history: [...history, userTurn],
    userText,
    coveredIssueIds: session.coveredIssueIds,
  });

  const ai = speakerFor(session.config.aiRole);
  const aiTurn = await appendTurn(
    turnOmit({
      sessionId,
      index: history.length + 1,
      role: "assistant",
      speaker: ai.speaker,
      speakerLabel: ai.label,
      text: result.say,
      mode: MODE_LABELS[session.config.mode].toLowerCase().includes("voice") ? "voice" : "text",
      citations: result.citations,
      uncertainty: result.uncertainty,
    }),
  );

  await updateMootSession(sessionId, {
    coveredIssueIds: result.coveredIssueIds,
    engine: result.engine,
  });

  return {
    userTurn,
    aiTurn,
    coveredIssueIds: result.coveredIssueIds,
    notice: result.notice,
  };
}

export interface FinishResult {
  scorecard: EvaluationResult;
  session: MootSession | null;
}

export async function finishSession(
  userId: string,
  sessionId: string,
  patch: { elapsedSeconds: number; notes?: string; presentation?: PresentationMetrics | null },
): Promise<FinishResult | null> {
  const existing = await getMootSession(sessionId);
  if (!existing || existing.userId !== userId) return null;

  const session = (await updateMootSession(sessionId, {
    elapsedSeconds: patch.elapsedSeconds,
    notes: patch.notes ?? existing.notes,
    presentation: patch.presentation ?? existing.presentation,
    status: "completed",
    endedAt: new Date().toISOString(),
  }))!;

  const transcript = await listTurns(sessionId);
  const scorecard = await evaluateSession({ session, transcript });

  await saveScorecard({
    ...scorecard,
    userId,
  });

  return { scorecard, session };
}

/* ------------------------------------------------------------------ */
/* Guest (stateless) sessions                                          */
/* ------------------------------------------------------------------ */

export interface GuestConfig extends TurnConfig {
  caseSlug: string;
  mode: MootSessionConfig["mode"];
}

export async function guestOpening(config: GuestConfig) {
  const mootCase = requireCase(config.caseSlug);
  const result = await runOpening({ mootCase, config });
  const ai = speakerFor(config.aiRole);
  const turn: Turn = {
    id: "guest-opening",
    sessionId: "guest",
    index: 0,
    role: "assistant",
    speaker: ai.speaker,
    speakerLabel: ai.label,
    text: result.say,
    createdAt: new Date().toISOString(),
    mode: "system",
    citations: result.citations,
    uncertainty: result.uncertainty ?? undefined,
  };
  return { turn, notice: result.notice, engine: result.engine };
}

export async function guestTurn(args: {
  config: GuestConfig;
  history: Turn[];
  coveredIssueIds: string[];
  userText: string;
}) {
  const mootCase = requireCase(args.config.caseSlug);
  const result = await runTurn({
    mootCase,
    config: args.config,
    history: args.history,
    userText: args.userText,
    coveredIssueIds: args.coveredIssueIds,
  });

  const now = new Date().toISOString();
  const ai = speakerFor(args.config.aiRole);

  const userTurn: Turn = {
    id: `guest-user-${args.history.length}`,
    sessionId: "guest",
    index: args.history.length,
    role: "user",
    speaker: "user",
    speakerLabel: "You",
    text: args.userText,
    createdAt: now,
    mode: MODE_LABELS[args.config.mode].toLowerCase().includes("voice") ? "voice" : "text",
    citations: [],
  };

  const aiTurn: Turn = {
    id: `guest-ai-${args.history.length + 1}`,
    sessionId: "guest",
    index: args.history.length + 1,
    role: "assistant",
    speaker: ai.speaker,
    speakerLabel: ai.label,
    text: result.say,
    createdAt: now,
    mode: "text",
    citations: result.citations,
    uncertainty: result.uncertainty ?? undefined,
  };

  return {
    userTurn,
    aiTurn,
    coveredIssueIds: result.coveredIssueIds,
    notice: result.notice,
  };
}

export interface GuestEvaluateInput {
  config: GuestConfig;
  transcript: Turn[];
  elapsedSeconds: number;
  notes?: string;
  presentation?: PresentationMetrics | null;
}

export async function guestEvaluate(input: GuestEvaluateInput): Promise<EvaluationResult> {
  const mootCase = requireCase(input.config.caseSlug);
  const provider = describeProvider();
  const now = new Date().toISOString();

  const synthetic: MootSession = {
    id: "guest",
    userId: "guest",
    config: {
      caseSlug: input.config.caseSlug,
      userRole: input.config.userRole,
      aiRole: input.config.aiRole,
      difficulty: input.config.difficulty,
      mode: input.config.mode,
      durationMinutes: input.config.durationMinutes,
      hideJudgment: input.config.hideJudgment,
      cameraEnabled: input.config.mode === "voice-camera",
      recordingConsent: false,
    },
    caseSnapshot: caseSnapshotFrom(mootCase),
    status: "completed",
    engine: provider.engine,
    providerLabel: provider.label,
    startedAt: now,
    endedAt: now,
    elapsedSeconds: input.elapsedSeconds,
    coveredIssueIds: [],
    notes: input.notes ?? "",
    presentation: input.presentation ?? undefined,
    createdAt: now,
    updatedAt: now,
  };

  return evaluateSession({ session: synthetic, transcript: input.transcript });
}

export function currentEngine() {
  const provider = getProvider();
  return provider;
}
