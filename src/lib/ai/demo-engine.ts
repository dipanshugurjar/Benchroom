import type {
  AiRole,
  Difficulty,
  MootCase,
  PracticeRole,
  Turn,
} from "../types";
import { AI_ROLE_LABELS, ROLE_LABELS } from "../types";

/**
 * Deterministic courtroom engine (demo mode).
 *
 * This runs when no AI credential is configured. It is not a language model: it
 * composes turns from the verified case material and from measurable properties
 * of what the practitioner actually wrote. It is deliberately transparent —
 * every surface that displays its output is labelled "Demo mode".
 *
 * Design goals: stay in character, stay grounded in the case record, ask real
 * judicial questions, and never assert anything about the case that the corpus
 * does not contain.
 */

export interface EngineTurnInput {
  mootCase: MootCase;
  userRole: PracticeRole;
  aiRole: AiRole;
  difficulty: Difficulty;
  hideJudgment: boolean;
  history: Turn[];
  userText: string;
  priorCoveredIssueIds: string[];
}

export interface EngineTurnOutput {
  say: string;
  uncertainty: string | null;
  questionsAsked: string[];
  provisionsEngaged: string[];
  coveredIssueIds: string[];
}

/* ------------------------------------------------------------------ */
/* Text analysis helpers                                               */
/* ------------------------------------------------------------------ */

function normalise(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

const STOP = new Set([
  "the", "a", "an", "and", "or", "of", "to", "in", "is", "are", "was", "were",
  "be", "been", "that", "this", "it", "its", "as", "at", "by", "for", "from",
  "with", "on", "not", "no", "but", "if", "then", "than", "so", "such", "which",
  "who", "whom", "whose", "what", "when", "where", "how", "any", "all", "may",
  "can", "will", "would", "should", "shall", "must", "have", "has", "had",
  "there", "their", "they", "them", "his", "her", "our", "your", "my", "i",
]);

function keywords(s: string): string[] {
  return normalise(s)
    .split(" ")
    .filter((w) => w.length > 3 && !STOP.has(w));
}

/** Extracts Article and Section references from free text. */
export function extractProvisionCitations(text: string): string[] {
  const found = new Set<string>();
  const articleRe = /\barticle\s+(\d{1,3}[a-z]?)\b/gi;
  const sectionRe = /\bsections?\s+(\d{1,3}[a-z]?(?:\s*\(\s*\d+\s*\))?)/gi;
  let m: RegExpExecArray | null;
  while ((m = articleRe.exec(text))) found.add(`Article ${m[1]}`);
  while ((m = sectionRe.exec(text))) {
    found.add(`Section ${m[1].replace(/\s+/g, "")}`);
  }
  return [...found];
}

/** Reduces a provision label such as "Article 19(1)(a) and 19(1)(g)" to keys. */
function provisionKeys(label: string): string[] {
  const out = new Set<string>();
  const articleRe = /\barticles?\s+([0-9]{1,3}[a-z]?)(?:\s*\(\s*\d+\s*\))?/gi;
  const sectionRe = /\bsections?\s+([0-9]{1,3}[a-z]?(?:\s*\(\s*\d+\s*\))?)/gi;
  let m: RegExpExecArray | null;
  while ((m = articleRe.exec(label))) out.add(`Article ${m[1]}`);
  while ((m = sectionRe.exec(label))) out.add(`Section ${m[1].replace(/\s+/g, "")}`);
  return [...out];
}

export function caseProvisionKeys(c: MootCase): Set<string> {
  const keys = new Set<string>();
  for (const p of c.provisions) for (const k of provisionKeys(p.label)) keys.add(k);
  for (const i of c.issues) for (const p of i.provisions) for (const k of provisionKeys(p)) keys.add(k);
  return keys;
}

function issueKeywordSets(c: MootCase) {
  return c.issues.map((issue) => ({
    id: issue.id,
    issue,
    words: new Set([
      ...keywords(issue.text),
      ...issue.provisions.flatMap((p) => keywords(p)),
    ]),
  }));
}

export function coverageFor(c: MootCase, text: string): string[] {
  const userWords = new Set(keywords(text));
  const hits: string[] = [];
  for (const { id, words } of issueKeywordSets(c)) {
    if (!words.size) continue;
    let overlap = 0;
    for (const w of userWords) if (words.has(w)) overlap += 1;
    // Two substantive terms on the correct issue is enough to count as engaged.
    if (overlap >= 2) hits.push(id);
  }
  return hits;
}

const COURTESY_RE =
  /\b(my lord|my lady|your lordship|your ladyship|your honour|your honors|respectfully|if the court pleases|may it please|with respect)\b/i;

const REASONING_MARKERS = [
  "because", "therefore", "since", "as such", "inasmuch", "the test", "the standard",
  "consequently", "it follows", "for the reason", "on the ground", "in so far as",
];

const CONCESSION_RE =
  /\b(i concede|we concede|i accept that|it is true that|admittedly|there is no dispute|i do not dispute|i cannot dispute)\b/i;

function containsAny(text: string, markers: string[]): boolean {
  const t = text.toLowerCase();
  return markers.some((m) => t.includes(m));
}

function hasFactAnchor(c: MootCase, text: string): boolean {
  const t = normalise(text);
  let hits = 0;
  for (const fact of c.materialFacts) {
    const words = keywords(fact).slice(0, 8);
    if (words.some((w) => t.includes(w))) hits += 1;
  }
  return hits > 0;
}

/** Deterministic index selection: stable for identical inputs, varied across turns. */
function pick<T>(options: T[], seed: string, salt: number): T {
  let h = 2166136261 ^ salt;
  for (let i = 0; i < seed.length; i += 1) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  const idx = Math.abs(h) % options.length;
  return options[idx];
}

/* ------------------------------------------------------------------ */
/* Composition                                                         */
/* ------------------------------------------------------------------ */

function courtesyFor(role: AiRole): string {
  if (role === "opposing-counsel") return "My learned friend.";
  if (role === "judicial-bench") return "Counsel,";
  return "Counsel.";
}

function contraryPoint(c: MootCase, userRole: PracticeRole, seed: string, salt: number) {
  const againstUser =
    userRole === "petitioner" || userRole === "prosecution"
      ? c.argumentFraming.respondent
      : c.argumentFraming.petitioner;
  const side =
    userRole === "petitioner" || userRole === "prosecution" ? "the answering side" : "the moving party";
  return { text: pick(againstUser, seed, salt), side };
}

const JUDGE_QUESTIONS: ((c: MootCase, ctx: TurnContext) => { say: string; label: string })[] = [
  (c, ctx) => ({
    say: `Which provision are you relying on for that submission, and on what basis do you say the restriction it contemplates is, or is not, reasonable?`,
    label: `Identify the provision engaged on ${ctx.issueLabel}`,
  }),
  (c, ctx) => ({
    say: `You have stated the conclusion. State the test you are applying, in the order in which the Court is to apply it.`,
    label: `State the legal test for ${ctx.issueLabel}`,
  }),
  (c, ctx) => ({
    say: `Assume the Court accepts your reading of the provision. What then follows on the facts recorded at ${ctx.factAnchor}?`,
    label: `Apply the provision to the material facts`,
  }),
  (c, ctx) => ({
    say: `The authority you are relying on — was the decision rendered on the same footing of facts as we have here, or is the similarity only at the level of the general principle?`,
    label: `Applicability of the authority`,
  }),
  (c, ctx) => ({
    say: `I want to be clear about the distinction you are drawing: which part of your submission is a finding of fact, and which part is an interpretation of law?`,
    label: `Separate fact from legal interpretation`,
  }),
  () => ({
    say: `What relief exactly are you seeking from this Court, and on which provision does the Court's power to grant it rest?`,
    label: `Formulate the relief sought`,
  }),
];

interface TurnContext {
  issueLabel: string;
  factAnchor: string;
  userRole: PracticeRole;
}

const OPPOSING_MOVES: ((c: MootCase, ctx: TurnContext, seed: string) => { say: string; label: string })[] = [
  (c, ctx, seed) => {
    const { text, side } = contraryPoint(c, ctx.userRole, seed, 3);
    return {
      say: `My learned friend's submission assumes its own conclusion. My case on behalf of ${side} is this: ${lowercaseFirst(text)} How do you answer that?`,
      label: `Put the contrary case on ${ctx.issueLabel}`,
    };
  },
  (c, ctx) => ({
    say: `Even accepting your construction of the provision, the consequence you invite is not the only consequence available on the language used. If the Court reads it as I do, does your argument survive?`,
    label: `Test the consequence of the construction`,
  }),
  (c, ctx) => ({
    say: `You have not taken me to the provision itself. Take me to the words, and explain what work they do that the general principle cannot do on its own.`,
    label: `Require the text of the provision`,
  }),
  (c, ctx) => ({
    say: `On your own account of the facts at ${ctx.factAnchor}, the harm you complain of is remote from the interest the provision protects. Why is that not fatal to the claim?`,
    label: `Challenge the factual foundation`,
  }),
  (c, ctx, seed) => {
    const prior = c.argumentFraming.petitioner.length > 1 ? pick(c.argumentFraming.petitioner, seed, 9) : null;
    return {
      say: `I note what was said earlier in support of the position — ${prior ? lowercaseFirst(prior) : "that the balance of convenience favours the petitioner"} You now appear to put it differently. Is the ground abandoned, or only reordered?`,
      label: `Identify a shift in the ground taken`,
    };
  },
];

function lowercaseFirst(s: string): string {
  return s.charAt(0).toLowerCase() + s.slice(1);
}

/** Recomputes the turn context for the current stage of the session. */
function makeContext(
  c: MootCase,
  history: Turn[],
  coveredIssueIds: string[],
  userRole: PracticeRole,
): TurnContext {
  const uncovered = c.issues.find((i) => !coveredIssueIds.includes(i.id)) ?? c.issues[0];
  const factLine = c.materialFacts[Math.min(history.length, c.materialFacts.length - 1)];
  return {
    issueLabel: uncovered?.text
      ? uncovered.text.replace(/^Whether\s+/i, "").replace(/\.$/, "")
      : "the issue before the court",
    factAnchor: factLine ? trimFact(factLine) : "the record",
    userRole,
  };
}

function trimFact(fact: string): string {
  const cleaned = fact.replace(/^[A-Z][^.]*?—\s*/, "");
  return cleaned.length > 90 ? `${cleaned.slice(0, 87)}…` : cleaned;
}

/* ------------------------------------------------------------------ */
/* Opening turn                                                        */
/* ------------------------------------------------------------------ */

export function demoOpening(input: {
  mootCase: MootCase;
  userRole: PracticeRole;
  aiRole: AiRole;
  difficulty: Difficulty;
  hideJudgment: boolean;
}): EngineTurnOutput {
  const { mootCase: c, aiRole, userRole, difficulty } = input;
  const firstIssue = c.issues[0];
  const seed = `${c.slug}:opening:${aiRole}:${userRole}`;

  const issueLabel = firstIssue
    ? firstIssue.text.replace(/^Whether\s+/i, "").replace(/\.$/, "")
    : "the question before the court";

  if (aiRole === "opposing-counsel") {
    const point = pick(c.argumentFraming.respondent, seed, 1);
    return {
      say: `Good morning. I appear for the respondent. Before we spend time on anything else, let me put my case squarely. ${capitaliseFirst(point)} Will my learned friend address that before going further?`,
      uncertainty: null,
      questionsAsked: ["Respond to the respondent's principal objection"],
      provisionsEngaged: [],
      coveredIssueIds: [],
    };
  }

  if (aiRole === "full-courtroom") {
    const point = pick(c.argumentFraming.respondent, seed, 2);
    return {
      say: `Court is in session. Counsel, the bench would first like to know the precise question you are inviting us to decide, namely ${issueLabel}. Respondent's counsel has already indicated the answer you will receive: ${lowercaseFirst(point)} Kindly commence.`,
      uncertainty: null,
      questionsAsked: [`Fix the question before the court: ${issueLabel}`],
      provisionsEngaged: [],
      coveredIssueIds: [],
    };
  }

  const pressure =
    difficulty === "Senior Counsel" || difficulty === "Advanced"
      ? "The bench is not minded to allow a survey of the whole case. Come to the provision and to the test."
      : "Take your own time, but keep to the question.";

  return {
    say: `Court is in session. Counsel, this bench will hear submissions on ${issueLabel}. ${pressure} You may commence.`,
    uncertainty: null,
    questionsAsked: [`Commence on ${issueLabel}`],
    provisionsEngaged: [],
    coveredIssueIds: [],
  };
}

function capitaliseFirst(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/* ------------------------------------------------------------------ */
/* In-session turn                                                     */
/* ------------------------------------------------------------------ */

export function demoTurn(input: EngineTurnInput): EngineTurnOutput {
  const { mootCase: c, aiRole, difficulty, history, userText, priorCoveredIssueIds, hideJudgment } = input;

  const coveredNow = coverageFor(c, userText);
  const coveredIssueIds = Array.from(new Set([...priorCoveredIssueIds, ...coveredNow]));

  const cited = extractProvisionCitations(userText);
  const known = caseProvisionKeys(c);
  const unverifiable = cited.filter(
    (p) => !known.has(p) && !/^Section\s*\d/i.test(p.replace(/\s/g, " ")),
  );
  const unknownSections = cited.filter(
    (p) => p.startsWith("Section") && !known.has(p),
  );

  const lastUserTurn = [...history].reverse().find((t) => t.role === "user");
  const earlierText = (lastUserTurn?.text ?? "").toLowerCase();
  const shiftedGround =
    Boolean(lastUserTurn) &&
    containsAny(userText, ["i now submit", "alternatively", "in the alternative", "rather"]) &&
    !containsAny(earlierText, ["alternatively", "in the alternative"]);

  const conceded = CONCESSION_RE.test(userText);
  const noReasoning = !containsAny(userText, REASONING_MARKERS) && userText.split(/\s+/).length > 25;
  const factAnchorUsed = hasFactAnchor(c, userText);
  const courteous = COURTESY_RE.test(userText);

  const ctx = makeContext(c, history, coveredIssueIds, input.userRole);

  const seed = `${c.slug}:${history.length}:${userText.slice(0, 48)}`;

  let uncertainty: string | null = null;
  const questionsAsked: string[] = [];

  // 1. Unverifiable authority — say so plainly, in every role.
  if (unknownSections.length) {
    uncertainty = `I cannot verify ${unknownSections.join(", ")} against the material for this case, so I am not able to treat it as settled. Kindly confirm the statute and the section number.`;
    questionsAsked.push("Confirm the authority relied on");
    return {
      say: `Before you go on — ${lowercaseFirst(uncertainty)}`,
      uncertainty,
      questionsAsked,
      provisionsEngaged: [],
      coveredIssueIds,
    };
  }

  // 2. Judge asking for the provision, where counsel has argued without one.
  if (
    (aiRole === "presiding-judge" || aiRole === "judicial-bench" || aiRole === "full-courtroom") &&
    cited.length === 0 &&
    userText.split(/\s+/).length > 18
  ) {
    const q = JUDGE_QUESTIONS[0](c, ctx);
    questionsAsked.push(q.label);
    return {
      say: `Counsel, you have made a submission of substance but I do not yet have the provision. ${q.say}`,
      uncertainty: null,
      questionsAsked,
      provisionsEngaged: [],
      coveredIssueIds,
    };
  }

  // 3. The practitioner conceded a point: hold them to it.
  if (conceded) {
    const move = aiRole === "opposing-counsel"
      ? "I am grateful for the concession, and I will hold my learned friend to it."
      : "That concession is noted and will be recorded.";
    const q = aiRole === "opposing-counsel"
      ? OPPOSING_MOVES[1](c, ctx, seed)
      : JUDGE_QUESTIONS[3](c, ctx);
    questionsAsked.push(q.label);
    return {
      say: `${move} ${q.say}`,
      uncertainty: null,
      questionsAsked,
      provisionsEngaged: coveredNow,
      coveredIssueIds,
    };
  }

  // 4. No reasoning offered on a long turn.
  if (noReasoning) {
    const q = JUDGE_QUESTIONS[1](c, ctx);
    questionsAsked.push(q.label);
    const opener =
      aiRole === "opposing-counsel"
        ? "My learned friend has stated a conclusion, not an argument."
        : "Counsel, the bench is being asked to accept a conclusion without the route to it.";
    return {
      say: `${opener} ${q.say}`,
      uncertainty: null,
      questionsAsked,
      provisionsEngaged: coveredNow,
      coveredIssueIds,
    };
  }

  // 5. A shift in the ground, if one is visible.
  if (shiftedGround) {
    const q = OPPOSING_MOVES[4](c, ctx, seed);
    questionsAsked.push(q.label);
    return {
      say: q.say,
      uncertainty: null,
      questionsAsked,
      provisionsEngaged: coveredNow,
      coveredIssueIds,
    };
  }

  // 6. Everything else: vary by role and by what the practitioner actually did.
  const judgeBank = factAnchorUsed ? JUDGE_QUESTIONS : [JUDGE_QUESTIONS[2], JUDGE_QUESTIONS[4], JUDGE_QUESTIONS[0]];
  const opposingBank = factAnchorUsed ? [OPPOSING_MOVES[0], OPPOSING_MOVES[1]] : OPPOSING_MOVES;

  if (aiRole === "full-courtroom") {
    const judgeQ = pick(JUDGE_QUESTIONS, seed, 5)(c, ctx);
    const opp = pick(opposingBank, seed, 6)(c, ctx, seed);
    questionsAsked.push(judgeQ.label, opp.label);
    return {
      say: `Bench: ${judgeQ.say} Respondent's counsel: and for my part, ${lowercaseFirst(opp.say)}`,
      uncertainty: null,
      questionsAsked,
      provisionsEngaged: coveredNow,
      coveredIssueIds,
    };
  }

  if (aiRole === "opposing-counsel") {
    const move = pick(opposingBank, seed, 7)(c, ctx, seed);
    questionsAsked.push(move.label);
    const prefix = courteous ? "" : "We may dispense with the courtesies. ";
    return {
      say: `${prefix}${move.say}`,
      uncertainty: null,
      questionsAsked,
      provisionsEngaged: coveredNow,
      coveredIssueIds,
    };
  }

  const question = pick(judgeBank, seed, 8)(c, ctx);
  questionsAsked.push(question.label);

  if (hideJudgment && coveredIssueIds.length >= c.issues.length && difficulty !== "Beginner") {
    return {
      say: `You have now addressed each of the questions this bench raised. The Court has heard you. Is there anything further you wish to add before I rise?`,
      uncertainty: null,
      questionsAsked: ["Invite closing submissions"],
      provisionsEngaged: coveredNow,
      coveredIssueIds,
    };
  }

  return {
    say: question.say,
    uncertainty: null,
    questionsAsked,
    provisionsEngaged: coveredNow,
    coveredIssueIds,
  };
}

/** Label describing the demo engine, used in the transcript header. */
export function demoEngineLabel(aiRole: AiRole): string {
  return `${AI_ROLE_LABELS[aiRole]} · deterministic demo engine`;
}

export const DEMO_ENGINE_DISCLOSURE =
  "Demo mode is active: no AI credential is configured, so turns are composed by Benchroom's deterministic engine from the verified case material and from what you actually wrote. It is not a language model and its questions are drawn from a fixed set. Add an API key to enable live AI.";

export const ROLE_DESCRIPTIONS: Record<PracticeRole, string> = {
  petitioner: "You open the case, carry the burden, and must satisfy the Court's questions.",
  respondent: "You answer the case made against you and must expose its weakest link.",
  prosecution:
    "You establish the offence, justify the sentence sought, and answer the defence on the law.",
  defence:
    "You test the prosecution case, press the presumption of innocence, and resist the sentence sought.",
};
