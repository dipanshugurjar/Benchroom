import { getCase } from "../cases";
import type { LiveSide, LiveTopic } from "../types";
import { LIVE_SIDE_SHORT } from "../types";
import { DEMO_ENGINE_DISCLOSURE } from "./demo-engine";
import { completeChat, getProvider, parseJsonObject } from "./provider";

/**
 * The bench for a live 1v1 moot.
 *
 * Two people argue opposite sides of a topic; this module produces the judge's
 * words. There are three moments: the opening when both counsel are present, a
 * short interjection when either side asks the bench to press a point, and the
 * ruling that closes the session.
 *
 * As everywhere else in Benchroom, when no AI credential is configured these
 * fall back to a clearly labelled deterministic response — the app never passes
 * demo text off as a language model.
 */

export const LIVE_JUDGE_ID = "bench";

export interface JudgeTurn {
  side?: LiveSide;
  speaker: string;
  text: string;
}

export interface JudgeResult {
  say: string;
  engine: "live" | "demo";
  notice?: string;
}

function caseBrief(topic: LiveTopic): string | null {
  if (topic.kind !== "case" || !topic.caseSlug) return null;
  const mootCase = getCase(topic.caseSlug);
  if (!mootCase) return null;
  return [
    `Case: ${mootCase.title} (${mootCase.citation}, ${mootCase.year}).`,
    `Material facts: ${mootCase.materialFacts.join(" ")}`,
    `Questions before the court: ${mootCase.issues.map((i) => i.text).join(" ")}`,
    `Holding: ${mootCase.holding}`,
  ].join("\n");
}

function topicLine(topic: LiveTopic): string {
  if (topic.kind === "case") {
    const brief = caseBrief(topic);
    return brief ?? `Moot on: ${topic.title}`;
  }
  return `Debate statement: ${topic.custom ?? topic.title}`;
}

function renderTranscript(turns: JudgeTurn[]): string {
  if (!turns.length) return "(No submissions yet.)";
  return turns
    .map((t) => `${t.speaker}: ${t.text}`)
    .join("\n");
}

const BASE_RULES = `You are the presiding judge in a live moot court. Two counsel are arguing: the Petitioner and the Respondent. You are a person on the bench, not an assistant.

- Speak the way a judge speaks aloud: short, direct sentences. No lists, no headings, no markdown, no parentheticals.
- Stay strictly on the material. Never invent authorities, facts or statutes. If counsel relies on something you cannot verify, say so and ask them to take you to it.
- Keep the Petitioner and Respondent distinct, and address them by their role.
- Never repeat a stock phrase. Vary your openings and your phrasing every time.`;

async function ask(
  system: string,
  user: string,
  maxTokens: number,
): Promise<JudgeResult> {
  const provider = getProvider();
  if (!provider.configured) {
    return { say: "", engine: "demo", notice: DEMO_ENGINE_DISCLOSURE };
  }
  try {
    const result = await completeChat({
      system,
      messages: [{ role: "user", content: user }],
      temperature: 0.6,
      maxTokens,
      json: true,
    });
    const parsed = parseJsonObject<{ say?: string }>(result.text);
    const say = (parsed?.say ?? result.text).trim();
    if (!say) throw new Error("empty ruling");
    return { say, engine: "live" };
  } catch {
    return { say: "", engine: "demo", notice: DEMO_ENGINE_DISCLOSURE };
  }
}

function demoOpening(topic: LiveTopic): string {
  return `We are on the record. The question today is ${topic.title.replace(/\.$/, "")}. Petitioner, you open; Respondent, you will answer. Take your time and take me to your authorities.`;
}

function demoInterject(topic: LiveTopic, asking: LiveSide | undefined): string {
  const asked = asking ? LIVE_SIDE_SHORT[asking] : "Counsel";
  return `${asked}, before we go further — I want you to be precise about the legal test you are asking me to apply, and why the material on the record takes you across it.`;
}

function demoRuling(topic: LiveTopic): string {
  return `Having heard both sides on ${topic.title.replace(/\.$/, "")}, and weighing the submissions against the material on the record, the court is not persuaded that the Petitioner has made out the case to the standard required. The petition is dismissed. This is a practice ruling reached from the arguments made in this session.`;
}

/** The bench's opening once both counsel are present. */
export async function judgeOpening(topic: LiveTopic): Promise<JudgeResult> {
  const system = `${BASE_RULES}

You are opening the session. State the question for determination in one or two sentences, then invite the Petitioner to begin. Do not decide anything yet.`;

  const user = `${topicLine(topic)}

Return JSON only: {"say": "your opening words"}.`;

  const result = await ask(system, user, 260);
  if (result.engine === "demo") result.say = demoOpening(topic);
  return result;
}

/** A short interjection when a side asks the bench to press a point. */
export async function judgeInterject(
  topic: LiveTopic,
  transcript: JudgeTurn[],
  asking?: LiveSide,
): Promise<JudgeResult> {
  const system = `${BASE_RULES}

The ${asking ? LIVE_SIDE_SHORT[asking] : "court"} has invited you to intervene. Ask one focused question or press one weakness in what has just been said. Two to four sentences at most. Do not deliver a ruling.`;

  const user = `${topicLine(topic)}

Submissions so far:
${renderTranscript(transcript)}

Return JSON only: {"say": "your interjection"}.`;

  const result = await ask(system, user, 320);
  if (result.engine === "demo") result.say = demoInterject(topic, asking);
  return result;
}

/** The ruling that closes the session. */
export async function judgeRuling(
  topic: LiveTopic,
  transcript: JudgeTurn[],
): Promise<JudgeResult> {
  const system = `${BASE_RULES}

You are delivering the ruling. In no more than about 200 words: state the question, note the strongest point each side made, apply the law to the material, and decide the matter one way or the other. Be decisive and give a reason. End by making clear the decision.`;

  const user = `${topicLine(topic)}

Full submissions:
${renderTranscript(transcript)}

Return JSON only: {"say": "your ruling"}.`;

  const result = await ask(system, user, 700);
  if (result.engine === "demo") result.say = demoRuling(topic);
  return result;
}
