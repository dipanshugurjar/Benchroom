import type {
  AiRole,
  Difficulty,
  MootCase,
  PracticeRole,
  SpeakerKind,
  Turn,
} from "../types";
import { AI_ROLE_LABELS } from "../types";
import {
  buildCourtroomSystemPrompt,
  buildOpeningInstruction,
  buildTranscriptMessages,
} from "./prompts";
import { completeChat, getProvider, parseJsonObject, ProviderError } from "./provider";
import {
  coverageFor,
  demoOpening,
  demoTurn,
  DEMO_ENGINE_DISCLOSURE,
} from "./demo-engine";
import { blindChunks, retrieve, type RetrievedChunk } from "../legal/retrieval";

/**
 * Conversation orchestration.
 *
 * One entry point per turn, two possible engines behind it. The live engine
 * sends the retrieved corpus to the configured model; the demo engine composes
 * a turn deterministically. Both return the same shape, and both are labelled
 * so the interface can never present demo output as a live model response.
 *
 * Citations attached to a turn are always taken from the retrieved material —
 * never from the model's own prose — so a turn can only cite what Benchroom
 * actually holds.
 */

export interface TurnConfig {
  userRole: PracticeRole;
  aiRole: AiRole;
  difficulty: Difficulty;
  hideJudgment: boolean;
  durationMinutes: number;
}

export interface RunTurnArgs {
  mootCase: MootCase;
  config: TurnConfig;
  history: Turn[];
  userText: string;
  coveredIssueIds: string[];
}

export interface EngineResult {
  say: string;
  uncertainty: string | null;
  questionsAsked: string[];
  citations: { label: string; url: string }[];
  coveredIssueIds: string[];
  engine: "live" | "demo";
  engineLabel: string;
  /** Set when the live engine was attempted and the demo engine took over. */
  notice?: string;
}

const HIDDEN_KINDS = new Set(["holding", "reasoning", "outcome", "significance"]);

/** Citations are restricted to retrieved, non-derived chunks. */
function citationsFrom(chunks: RetrievedChunk[], limit = 2): { label: string; url: string }[] {
  const seen = new Set<string>();
  const out: { label: string; url: string }[] = [];
  for (const chunk of chunks) {
    if (chunk.derived) continue;
    const url = chunk.sources[0];
    if (!url || seen.has(url + chunk.label)) continue;
    seen.add(url + chunk.label);
    out.push({ label: `${chunk.caseTitle} — ${chunk.label}`, url });
    if (out.length >= limit) break;
  }
  return out;
}

function contextFor(mootCase: MootCase, query: string, hideJudgment: boolean): RetrievedChunk[] {
  const scoped = retrieve(query, { caseSlug: mootCase.slug, limit: 10 });
  const pool = scoped.length
    ? scoped
    : hideJudgment
      ? blindChunks(mootCase.slug)
      : retrieve(query, { caseSlug: mootCase.slug, includeDerived: true, limit: 10 });
  const filtered = hideJudgment ? pool.filter((c) => !HIDDEN_KINDS.has(c.kind)) : pool;
  // If retrieval came up empty (a very short turn), fall back to the case's own
  // facts and issues so the model is never left without grounded material.
  if (filtered.length) return filtered.slice(0, 8);
  return (hideJudgment ? blindChunks(mootCase.slug) : retrieve("material facts issues", {
    caseSlug: mootCase.slug,
    limit: 8,
  })).filter((c) => !hideJudgment || !HIDDEN_KINDS.has(c.kind));
}

export function speakerFor(aiRole: AiRole): { speaker: SpeakerKind; label: string } {
  return { speaker: aiRole as SpeakerKind, label: AI_ROLE_LABELS[aiRole] };
}

/** The opening turn, produced before the practitioner has said anything. */
export async function runOpening(args: {
  mootCase: MootCase;
  config: TurnConfig;
}): Promise<EngineResult> {
  const { mootCase, config } = args;
  const provider = getProvider();

  const demo = () =>
    demoOpening({
      mootCase,
      userRole: config.userRole,
      aiRole: config.aiRole,
      difficulty: config.difficulty,
      hideJudgment: config.hideJudgment,
    });

  if (!provider.configured) {
    const out = demo();
    return {
      say: out.say,
      uncertainty: out.uncertainty,
      questionsAsked: out.questionsAsked,
      citations: citationsFrom(contextFor(mootCase, "material facts issues parties", config.hideJudgment), 2),
      coveredIssueIds: out.coveredIssueIds,
      engine: "demo",
      engineLabel: `${provider.label} · deterministic engine`,
    };
  }

  const context = contextFor(mootCase, "material facts issues parties", config.hideJudgment);
  const system = buildCourtroomSystemPrompt({
    mootCase,
    userRole: config.userRole,
    aiRole: config.aiRole,
    difficulty: config.difficulty,
    context,
    hideJudgment: config.hideJudgment,
  });

  try {
    const result = await completeChat({
      system,
      messages: [{ role: "user", content: buildOpeningInstruction({
        mootCase,
        userRole: config.userRole,
        aiRole: config.aiRole,
        durationMinutes: config.durationMinutes,
      }) }],
      temperature: 0.6,
      maxTokens: 500,
      json: true,
    });
    const parsed = parseJsonObject<{ say?: string; uncertainty?: string | null; questionsAsked?: string[] }>(result.text);
    const say = parsed?.say?.trim();
    if (!say) throw new ProviderError("The model returned an unusable opening turn.", 502);

    return {
      say,
      uncertainty: parsed?.uncertainty?.trim() || null,
      questionsAsked: (parsed?.questionsAsked ?? []).filter((q) => typeof q === "string"),
      citations: citationsFrom(context, 2),
      coveredIssueIds: [],
      engine: "live",
      engineLabel: `${provider.label} · ${provider.model}`,
    };
  } catch (err) {
    const out = demo();
    return {
      say: out.say,
      uncertainty: out.uncertainty,
      questionsAsked: out.questionsAsked,
      citations: citationsFrom(context, 2),
      coveredIssueIds: out.coveredIssueIds,
      engine: "demo",
      engineLabel: `${provider.label} unavailable · deterministic engine`,
      notice: describeFailure(err),
    };
  }
}

/** A single exchange: the practitioner's turn produces the engine's answer. */
export async function runTurn(args: RunTurnArgs): Promise<EngineResult> {
  const { mootCase, config, history, userText, coveredIssueIds } = args;
  const provider = getProvider();

  const coveredNow = coverageFor(mootCase, userText);
  const mergedCovered = Array.from(new Set([...coveredIssueIds, ...coveredNow]));

  const demo = () =>
    demoTurn({
      mootCase,
      userRole: config.userRole,
      aiRole: config.aiRole,
      difficulty: config.difficulty,
      hideJudgment: config.hideJudgment,
      history,
      userText,
      priorCoveredIssueIds: coveredIssueIds,
    });

  const context = contextFor(mootCase, userText, config.hideJudgment);

  if (!provider.configured) {
    const out = demo();
    return {
      say: out.say,
      uncertainty: out.uncertainty,
      questionsAsked: out.questionsAsked,
      citations: citationsFrom(context, 2),
      coveredIssueIds: mergedCovered,
      engine: "demo",
      engineLabel: `${provider.label} · deterministic engine`,
    };
  }

  const system = buildCourtroomSystemPrompt({
    mootCase,
    userRole: config.userRole,
    aiRole: config.aiRole,
    difficulty: config.difficulty,
    context,
    hideJudgment: config.hideJudgment,
  });

  try {
    const result = await completeChat({
      system,
      messages: [
        ...buildTranscriptMessages(history),
        { role: "user", content: userText },
      ],
      temperature: 0.6,
      maxTokens: 600,
      json: true,
    });
    const parsed = parseJsonObject<{
      say?: string;
      uncertainty?: string | null;
      questionsAsked?: string[];
      provisionsEngaged?: string[];
    }>(result.text);
    const say = parsed?.say?.trim();
    if (!say) throw new ProviderError("The model returned an unusable turn.", 502);

    return {
      say,
      uncertainty: parsed?.uncertainty?.trim() || null,
      questionsAsked: (parsed?.questionsAsked ?? []).filter((q) => typeof q === "string"),
      citations: citationsFrom(context, 3),
      coveredIssueIds: mergedCovered,
      engine: "live",
      engineLabel: `${provider.label} · ${provider.model}`,
    };
  } catch (err) {
    const out = demo();
    return {
      say: out.say,
      uncertainty: out.uncertainty,
      questionsAsked: out.questionsAsked,
      citations: citationsFrom(context, 2),
      coveredIssueIds: mergedCovered,
      engine: "demo",
      engineLabel: `${provider.label} unavailable · deterministic engine`,
      notice: describeFailure(err),
    };
  }
}

function describeFailure(err: unknown): string {
  if (err instanceof ProviderError) {
    return `The live AI service could not complete this turn (${err.message}). Benchroom's deterministic engine answered instead, and this turn is labelled as demo output.`;
  }
  return "The live AI service could not complete this turn, so Benchroom's deterministic engine answered instead. This turn is labelled as demo output.";
}

export { DEMO_ENGINE_DISCLOSURE };
