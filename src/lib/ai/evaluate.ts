import {
  SCORECARD_DISCLAIMER,
  SCORING_CRITERIA,
  type CriterionKey,
  type CriterionScore,
  type MootCase,
  type MootSession,
  type PracticeRole,
  type Scorecard,
  type Turn,
} from "../types";
import { ROLE_LABELS } from "../types";
import { clamp } from "../utils";
import {
  caseProvisionKeys,
  coverageFor,
  extractProvisionCitations,
} from "./demo-engine";
import { getProvider, completeChat, parseJsonObject } from "./provider";
import {
  buildEvaluationSystemPrompt,
  buildEvaluationUserPrompt,
} from "./prompts";
import { CASES_BY_SLUG } from "../cases";

/**
 * Performance evaluation.
 *
 * Two paths, one contract:
 *  - Live: the configured model scores the criteria, and every piece of evidence
 *    it returns is checked against the transcript. Quotes that cannot be found
 *    are discarded, and a criterion left without verifiable evidence is marked
 *    unavailable rather than scored.
 *  - Demo: a transparent rubric computed from measurable properties of the
 *    transcript (provisions cited, reasoning connectives, factual anchoring,
 *    responses to challenges, signposting).
 *
 * In both paths the overall score is the sum of the criteria that could be
 * assessed, and the scorecard states explicitly which were not.
 */

export interface EvaluationInput {
  session: MootSession;
  transcript: Turn[];
}

export type EvaluationResult = Omit<Scorecard, "id" | "createdAt" | "userId">;

/* ------------------------------------------------------------------ */
/* Shared helpers                                                      */
/* ------------------------------------------------------------------ */

function userTurns(transcript: Turn[]): Turn[] {
  return transcript.filter((t) => t.role === "user");
}

function assistantTurns(transcript: Turn[]): Turn[] {
  return transcript.filter((t) => t.role === "assistant");
}

function normalise(s: string): string {
  return s.toLowerCase().replace(/\s+/g, " ").trim();
}

function sentences(text: string): string[] {
  return text
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

function words(text: string): string[] {
  return text.split(/\s+/).filter(Boolean);
}

function quoteOf(turn: Turn, limit = 220): string {
  const clean = turn.text.replace(/\s+/g, " ").trim();
  return clean.length <= limit ? clean : `${clean.slice(0, limit - 1)}…`;
}

const REBUTTAL_MARKERS = [
  "however", "but ", "with respect", "that does not", "i differ", "distinguish",
  "to that i say", "on the contrary", "that is not correct", "i must differ",
  "my answer is", "the answer is",
];

const COURTESY_MARKERS = [
  "my lord", "my lady", "your lordship", "your honour", "respectfully",
  "if the court pleases", "may it please", "with respect", "the court",
];

const SIGNPOST_MARKERS = [
  "first", "firstly", "second", "secondly", "third", "thirdly", "finally",
  "in conclusion", "to conclude", "my submissions are", "to summarise",
  "in the alternative", "i will address", "let me address", "turning to",
];

const REASONING_MARKERS = [
  "because", "therefore", "since", "as such", "inasmuch", "it follows",
  "consequently", "for the reason", "on the ground", "in so far as", "the reason being",
];

const TEST_MARKERS = [
  "test", "standard", "threshold", "proportional", "reasonable restriction",
  "arbitrary", "manifest", "burden", "satisfied that", "the court must ask",
];

const CONCLUSION_MARKERS = [
  "in conclusion", "to conclude", "for these reasons", "i therefore pray",
  "i pray", "in the premises", "accordingly", "for the aforesaid reasons",
];

const FILLERS = ["um", "uh", "erm", "like", "you know", "basically", "actually", "sort of", "kind of"];

function countMarkers(container: string, markers: string[]): number {
  const t = container.toLowerCase();
  let n = 0;
  for (const m of markers) {
    let idx = t.indexOf(m);
    while (idx !== -1) {
      n += 1;
      idx = t.indexOf(m, idx + m.length);
    }
  }
  return n;
}

function containsMarker(container: string, markers: string[]): boolean {
  const t = container.toLowerCase();
  return markers.some((m) => t.includes(m));
}

function materialFactKeywords(mootCase: MootCase): { fact: string; words: string[] }[] {
  return mootCase.materialFacts.map((fact) => ({
    fact,
    words: normalise(fact)
      .split(" ")
      .filter((w) => w.length > 5)
      .slice(0, 10),
  }));
}

function factsReferenced(mootCase: MootCase, text: string): number {
  const t = normalise(text);
  let hits = 0;
  for (const { words: ws } of materialFactKeywords(mootCase)) {
    if (ws.some((w) => t.includes(w))) hits += 1;
  }
  return hits;
}

/* ------------------------------------------------------------------ */
/* Engagement metrics                                                  */
/* ------------------------------------------------------------------ */

function engagementMetrics(input: EvaluationInput) {
  const users = userTurns(input.transcript);
  const userWords = users.reduce((n, t) => n + words(t.text).length, 0);
  const covered = new Set(input.session.coveredIssueIds);
  for (const t of users) for (const id of coverageForByCase(input, t.text)) covered.add(id);

  return {
    users,
    userWords,
    coveredIssues: [...covered],
    totalIssues: caseFor(input).issues.length,
    durationSeconds: input.session.elapsedSeconds,
    speakingSeconds: input.session.presentation?.speakingSeconds ?? Math.round((userWords / 130) * 60),
  };
}

function caseFor(input: EvaluationInput): MootCase {
  const found = CASES_BY_SLUG.get(input.session.config.caseSlug);
  if (!found) {
    throw new Error(`Session refers to an unknown case: ${input.session.config.caseSlug}`);
  }
  return found;
}

function coverageForByCase(input: EvaluationInput, text: string): string[] {
  return coverageFor(caseFor(input), text);
}

/* ------------------------------------------------------------------ */
/* Demo rubric                                                         */
/* ------------------------------------------------------------------ */

function demoCriteria(input: EvaluationInput): CriterionScore[] {
  const c = caseFor(input);
  const { users, userWords, coveredIssues, totalIssues } = engagementMetrics(input);
  const known = caseProvisionKeys(c);
  const allText = users.map((t) => t.text).join("\n");

  const turnMetrics = users.map((t) => {
    const cited = extractProvisionCitations(t.text);
    const correct = cited.filter((p) => known.has(p));
    return {
      turn: t,
      cited,
      correct,
      hasAuthority: cited.length > 0 || /\b(judgment|precedent|authority|constitution|held)\b/i.test(t.text),
      hasReasoning: containsMarker(t.text, REASONING_MARKERS),
      hasTest: containsMarker(t.text, TEST_MARKERS),
      facts: factsReferenced(c, t.text),
      courteous: containsMarker(t.text, COURTESY_MARKERS),
      signposted: containsMarker(t.text, SIGNPOST_MARKERS),
    };
  });

  const n = Math.max(1, turnMetrics.length);
  const authorityRatio = turnMetrics.filter((m) => m.hasAuthority).length / n;
  const reasoningRatio = turnMetrics.filter((m) => m.hasReasoning).length / n;
  const testRatio = turnMetrics.filter((m) => m.hasTest).length / n;
  const factTurnRatio = turnMetrics.filter((m) => m.facts > 0).length / n;
  const distinctFacts = new Set(
    turnMetrics.flatMap((m, i) => Array.from({ length: m.facts }, () => `f${i}`)),
  ).size;
  const factDepth = users.reduce((max, t) => Math.max(max, factsReferenced(c, t.text)), 0);
  const coverageRatio = totalIssues ? coveredIssues.length / totalIssues : 0;
  const signpostRatio = turnMetrics.filter((m) => m.signposted).length / n;
  const courtesyRatio = turnMetrics.filter((m) => m.courteous).length / n;

  // Responses to the bench: a user turn that follows an assistant question and
  // engages with it in substance.
  const ordered = [...input.transcript].sort((a, b) => a.index - b.index);
  let challenges = 0;
  let answered = 0;
  let rebuttals = 0;
  for (let i = 0; i < ordered.length; i += 1) {
    const t = ordered[i];
    if (t.role !== "assistant") continue;
    const prev = ordered[i - 1];
    challenges += 1;
    const next = ordered[i + 1];
    if (!next || next.role !== "user") continue;
    const nextWords = words(next.text).length;
    const engages =
      nextWords >= 12 &&
      (containsMarker(next.text, REBUTTAL_MARKERS) ||
        coverageFor(c, next.text).length > 0 ||
        extractProvisionCitations(next.text).length > 0 ||
        (prev ? sharedTerms(prev.text, next.text) >= 2 : false));
    if (engages) answered += 1;
    if (containsMarker(next.text, REBUTTAL_MARKERS)) rebuttals += 1;
  }
  const responseRatio = challenges ? answered / challenges : 0;
  const rebuttalRatio = n ? rebuttals / n : 0;

  // Clarity signals
  const allSentences = users.flatMap((t) => sentences(t.text));
  const avgSentence = allSentences.length
    ? words(allSentences.join(" ")).length / allSentences.length
    : 0;
  const sentenceQuality =
    avgSentence === 0
      ? 0
      : avgSentence < 10
        ? avgSentence / 10
        : avgSentence <= 30
          ? 1
          : clamp(1 - (avgSentence - 30) / 40, 0.15, 1);
  const fillerCount = countMarkers(allText, FILLERS);
  const fillerPer100 = userWords ? (fillerCount / userWords) * 100 : 0;
  const fillerQuality = clamp(1 - fillerPer100 / 3, 0, 1);
  const lengthAdequacy = clamp(userWords / (40 * Math.max(1, users.length)), 0, 1);

  const hasOrderedSequence =
    /\b(first|firstly)\b/i.test(allText) && /\b(second|secondly|finally|in conclusion)\b/i.test(allText);
  const hasConclusion = containsMarker(allText, CONCLUSION_MARKERS);

  const allocated = input.session.config.durationMinutes * 60;
  const balance =
    allocated > 0 ? clamp(1 - Math.abs(userWords / (allocated * (130 / 60)) - 0.55) / 0.55, 0, 1) : null;

  const ev = (key: CriterionKey, filter: (m: (typeof turnMetrics)[number]) => boolean, limit = 3) =>
    turnMetrics
      .filter(filter)
      .slice(0, limit)
      .map((m) => ({ quote: quoteOf(m.turn), turnIndex: m.turn.index }));

  const scores: Record<CriterionKey, { score: number | null; comment: string; evidence: { quote: string; turnIndex: number }[] }> = {
    "legal-knowledge": {
      score: Math.round(20 * (0.55 * authorityRatio + 0.45 * coverageRatio)),
      comment:
        `Authorities or provisions were named in ${Math.round(authorityRatio * 100)}% of your submissions, and ${coveredIssues.length} of ${totalIssues} issues before the court were engaged. ` +
        (coverageRatio < 1
          ? "Ground that is never touched cannot attract marks."
          : "Coverage of the issues was complete."),
      evidence: ev("legal-knowledge", (m) => m.hasAuthority),
    },
    "legal-reasoning": {
      score: Math.round(20 * (0.65 * reasoningRatio + 0.35 * testRatio)),
      comment:
        `${Math.round(reasoningRatio * 100)}% of your submissions carried an express reason ("because", "therefore") and a legal test was articulated in ${Math.round(testRatio * 100)}% of them.`,
      evidence: ev("legal-reasoning", (m) => m.hasReasoning || m.hasTest),
    },
    "application-of-facts": {
      score: Math.round(15 * (0.55 * factTurnRatio + 0.45 * clamp(factDepth / 3, 0, 1))),
      comment:
        `Material facts were engaged in ${Math.round(factTurnRatio * 100)}% of your submissions; the densest single submission touched ${factDepth} distinct facts. ` +
        `Distinct facts referenced across the session: ${distinctFacts}.`,
      evidence: ev("application-of-facts", (m) => m.facts > 0),
    },
    counterarguments: {
      score: Math.round(15 * (0.55 * responseRatio + 0.45 * rebuttalRatio)),
      comment:
        `You answered ${answered} of ${challenges} points put to you, and used express rebuttal language in ${Math.round(rebuttalRatio * 100)}% of your submissions.`,
      evidence: ev("counterarguments", () => true, 2),
    },
    "advocacy-clarity": {
      score: Math.round(10 * (0.6 * sentenceQuality + 0.2 * fillerQuality + 0.2 * lengthAdequacy)),
      comment:
        `Average sentence length was ${Math.round(avgSentence)} words. ` +
        (fillerCount
          ? `${fillerCount} filler expression(s) were counted across ${userWords} words.`
          : "No filler expressions were counted."),
      evidence: ev("advocacy-clarity", () => true, 1),
    },
    structure: {
      score: Math.round(
        10 * (0.5 * signpostRatio + 0.3 * (hasOrderedSequence ? 1 : 0) + 0.2 * (hasConclusion ? 1 : 0)),
      ),
      comment:
        `Signposting appeared in ${Math.round(signpostRatio * 100)}% of submissions. ` +
        (hasOrderedSequence
          ? "An ordered sequence of submissions was visible."
          : "No ordered sequence ('first… then… finally') was discernible.") +
        (hasConclusion ? " A closing submission was delivered." : " No closing submission was delivered."),
      evidence: ev("structure", (m) => m.signposted),
    },
    "courtroom-communication": {
      score: Math.round(5 * (0.6 * courtesyRatio + 0.4 * responseRatio)),
      comment: `Courtroom courtesies and forms of address appeared in ${Math.round(courtesyRatio * 100)}% of submissions.`,
      evidence: ev("courtroom-communication", (m) => m.courteous, 2),
    },
    "time-management": {
      score: balance === null ? null : Math.round(5 * balance),
      comment:
        balance === null
          ? "No time limit was set for this session, so the use of time could not be assessed."
          : `You used ${input.session.elapsedSeconds}s of the allotted ${allocated}s across ${userWords} words of submissions.`,
      evidence: [],
    },
  };

  return SCORING_CRITERIA.map((criterion) => {
    const s = scores[criterion.key];
    const tooShort = userWords < 60;
    const unavailable =
      s.score === null ||
      tooShort ||
      (criterion.key === "counterarguments" && challenges === 0);
    return {
      key: criterion.key,
      label: criterion.label,
      max: criterion.max,
      score: unavailable ? null : clamp(s.score ?? 0, 0, criterion.max),
      evidence: s.evidence,
      comment: unavailable && s.score !== null
        ? `${s.comment} Not scored: ${tooShort ? "the session did not contain enough material" : "no challenge was put to you during the session"}.`
        : s.comment,
    };
  });
}

function sharedTerms(a: string, b: string): number {
  const aw = new Set(normalise(a).split(" ").filter((w) => w.length > 5));
  const bw = new Set(normalise(b).split(" ").filter((w) => w.length > 5));
  let shared = 0;
  for (const w of aw) if (bw.has(w)) shared += 1;
  return shared;
}

/* ------------------------------------------------------------------ */
/* Live model path                                                     */
/* ------------------------------------------------------------------ */

interface ModelEvaluation {
  criteria?: { key?: string; score?: number | null; comment?: string; evidence?: { quote?: string; turnIndex?: number }[] }[];
  strongestArgument?: { quote?: string; turnIndex?: number; reason?: string } | null;
  weakestArgument?: { quote?: string; turnIndex?: number; reason?: string } | null;
  missedIssues?: { issueId?: string; note?: string }[];
  incorrectReferences?: { claim?: string; turnIndex?: number; note?: string }[];
  improvements?: string[];
  suggestedCounterarguments?: string[];
  strongerArgumentExample?: { issueText?: string; text?: string } | null;
}

async function liveCriteria(
  input: EvaluationInput,
): Promise<{ criteria: CriterionScore[]; model: ModelEvaluation } | null> {
  const c = caseFor(input);
  const users = userTurns(input.transcript);
  const transcript = input.transcript
    .map((t) => `T${t.index} [${t.speakerLabel}] ${t.text}`)
    .join("\n\n");

  const result = await completeChat({
    system: buildEvaluationSystemPrompt(),
    messages: [
      {
        role: "user",
        content: buildEvaluationUserPrompt({
          mootCase: c,
          userRole: input.session.config.userRole,
          aiRole: input.session.config.aiRole,
          difficulty: input.session.config.difficulty,
          durationSeconds: input.session.elapsedSeconds,
          allottedSeconds: input.session.config.durationMinutes * 60,
          hideJudgment: input.session.config.hideJudgment,
          transcript,
          coveredIssueIds: input.session.coveredIssueIds,
        }),
      },
    ],
    temperature: 0.2,
    maxTokens: 2400,
    json: true,
  });

  const parsed = parseJsonObject<ModelEvaluation>(result.text);
  if (!parsed?.criteria?.length) return null;

  const haystack = normalise(transcript);
  const byKey = new Map(parsed.criteria.map((c2) => [c2.key ?? "", c2]));

  const criteria: CriterionScore[] = SCORING_CRITERIA.map((criterion) => {
    const raw = byKey.get(criterion.key);
    if (!raw) {
      return {
        key: criterion.key,
        label: criterion.label,
        max: criterion.max,
        score: null,
        evidence: [],
        comment: "The examiner returned no assessment for this criterion.",
      };
    }

    const evidence = (raw.evidence ?? [])
      .map((e) => ({
        quote: String(e.quote ?? "").replace(/\s+/g, " ").trim(),
        turnIndex: Number.isFinite(e.turnIndex) ? Number(e.turnIndex) : -1,
      }))
      .filter((e) => e.quote.length > 0 && haystack.includes(normalise(e.quote)));

    const dropped = (raw.evidence ?? []).length - evidence.length;
    const numeric = typeof raw.score === "number" ? clamp(raw.score, 0, criterion.max) : null;

    if (numeric === null) {
      return {
        key: criterion.key,
        label: criterion.label,
        max: criterion.max,
        score: null,
        evidence,
        comment: raw.comment?.trim() || "Not assessable from the transcript.",
      };
    }

    if (!evidence.length) {
      return {
        key: criterion.key,
        label: criterion.label,
        max: criterion.max,
        score: null,
        evidence: [],
        comment:
          "Not scored: the examiner's supporting quotations could not be located in the transcript, so the assessment could not be verified.",
      };
    }

    return {
      key: criterion.key,
      label: criterion.label,
      max: criterion.max,
      score: numeric,
      evidence,
      comment:
        (raw.comment?.trim() || "") +
        (dropped > 0
          ? ` (${dropped} further quotation(s) were discarded because they did not appear in the transcript.)`
          : ""),
    };
  });

  // Guard against an obviously unusable evaluation.
  if (criteria.every((criterion) => criterion.score === null)) {
    return null;
  }

  return { criteria, model: parsed };
}

/* ------------------------------------------------------------------ */
/* Composition                                                         */
/* ------------------------------------------------------------------ */

export async function evaluateSession(
  input: EvaluationInput,
): Promise<EvaluationResult> {
  const c = caseFor(input);
  const provider = getProvider();
  const metrics = engagementMetrics(input);

  let criteria: CriterionScore[];
  let model: ModelEvaluation | null = null;
  let engine: "live" | "demo" = "demo";
  let engineLabel = "Benchroom deterministic rubric (demo mode)";

  if (provider.configured) {
    try {
      const live = await liveCriteria(input);
      if (live) {
        criteria = live.criteria;
        model = live.model;
        engine = "live";
        engineLabel = `${provider.label} · ${provider.model}`;
      } else {
        criteria = demoCriteria(input);
        engineLabel =
          "Benchroom deterministic rubric (the model's evaluation could not be verified, so the rubric was used instead)";
      }
    } catch (err) {
      console.error("[benchroom] live evaluation failed, using the deterministic rubric", err);
      criteria = demoCriteria(input);
      engineLabel =
        "Benchroom deterministic rubric (the AI evaluation could not be completed, so the rubric was used instead)";
    }
  } else {
    criteria = demoCriteria(input);
  }

  const scored = criteria.filter((k) => k.score !== null);
  const overall = scored.reduce((n, k) => n + (k.score ?? 0), 0);
  const scoredMax = scored.reduce((n, k) => n + k.max, 0);
  const unavailableCriteria = criteria
    .filter((k) => k.score === null)
    .map((k) => ({ key: k.key, label: k.label, reason: k.comment }));

  const users = userTurns(input.transcript);
  const ranked = users
    .map((t) => ({
      turn: t,
      score:
        extractProvisionCitations(t.text).length * 3 +
        countMarkers(t.text, REASONING_MARKERS) * 2 +
        factsReferenced(c, t.text) * 2 +
        coverageFor(c, t.text).length * 2 +
        countMarkers(t.text, TEST_MARKERS),
    }))
    .filter((r) => words(r.turn.text).length >= 8)
    .sort((a, b) => b.score - a.score || a.turn.index - b.turn.index);

  const strongest = ranked[0] ?? null;
  const weakest = ranked.length > 1 ? ranked[ranked.length - 1] : null;

  const covered = metrics.coveredIssues;
  const missed = c.issues.filter((i) => !covered.includes(i.id));

  const known = caseProvisionKeys(c);
  const incorrectReferences = users
    .flatMap((t) =>
      extractProvisionCitations(t.text)
        .filter((p) => !known.has(p))
        .map((p) => {
          const numeric = Number(p.replace(/[^0-9]/g, ""));
          const impossibleArticle =
            p.startsWith("Article") && (numeric === 0 || numeric > 395);
          return {
            claim: p,
            turnIndex: t.index,
            note: impossibleArticle
              ? `${p} does not exist: the Constitution has 395 articles.`
              : `${p} is not among the provisions engaged in this case. Confirm that it is the provision you intend to rely on.`,
          };
        }),
    )
    .slice(0, 6);

  const userRole: PracticeRole = input.session.config.userRole;
  const opposingFraming =
    userRole === "petitioner" || userRole === "prosecution"
      ? c.argumentFraming.respondent
      : c.argumentFraming.petitioner;

  const improvements = buildImprovements({
    criteria,
    missedCount: missed.length,
    totalIssues: c.issues.length,
    userWords: metrics.userWords,
    userTurns: users.length,
  });

  const suggestedCounterarguments = opposingFraming.slice(0, 4);

  const weakestIssue = missed[0] ?? c.issues[0];
  const strongerArgumentExample = weakestIssue
    ? {
        issueText: weakestIssue.text,
        text: [
          `On the question whether ${weakestIssue.text.replace(/^Whether\s+/i, "").replace(/\.$/, "")}, I would put it in four steps.`,
          `First, the provision engaged is ${weakestIssue.provisions.join(" and ")}.`,
          `Second, the test the Court applies is set out in the provision itself, and the burden is on the party asserting the exception.`,
          `Third, on the facts, ${c.materialFacts[0]?.replace(/\.$/, "") ?? "the record establishes the jurisdictional facts"}.`,
          `Fourth, answering the contrary case, ${opposingFraming[0] ? opposingFraming[0].replace(/\.$/, "") : "the contrary submission assumes its own conclusion"}.`,
          `For these reasons I submit that the answer to the question is in my client's favour.`,
        ].join(" "),
      }
    : null;

  const method = methodText({ criteria, overall, scoredMax, unavailableCriteria, metrics: metrics.coveredIssues.length });

  return {
    sessionId: input.session.id,
    overall,
    scoredMax,
    criteria,
    strongestArgument: strongest
      ? {
          quote: quoteOf(strongest.turn),
          turnIndex: strongest.turn.index,
          reason:
            "This submission combined the most grounding signals in the transcript: provisions named, reasoning expressed, and material facts applied.",
        }
      : null,
    weakestArgument: weakest
      ? {
          quote: quoteOf(weakest.turn),
          turnIndex: weakest.turn.index,
          reason:
            "This submission carried the fewest grounding signals: it advanced a position without naming a provision, expressing a reason, or anchoring itself in the material facts.",
        }
      : null,
    missedIssues: missed.map((i) => ({
      issueId: i.id,
      text: i.text,
      note: "The session record shows no submission directed at this question.",
    })),
    incorrectReferences,
    improvements,
    suggestedCounterarguments,
    strongerArgumentExample,
    unavailableCriteria,
    methodology: method,
    engagement: {
      userTurns: users.length,
      userWords: metrics.userWords,
      speakingSeconds: metrics.speakingSeconds,
      coveredIssues: metrics.coveredIssues,
      totalIssues: metrics.totalIssues,
      durationSeconds: input.session.elapsedSeconds,
    },
    presentation: input.session.presentation ?? null,
    engine,
    engineLabel:
      engine === "live"
        ? engineLabel
        : `${engineLabel}${model ? "" : ""}`,
  };
}

function buildImprovements(args: {
  criteria: CriterionScore[];
  missedCount: number;
  totalIssues: number;
  userWords: number;
  userTurns: number;
}): string[] {
  const out: string[] = [];
  const get = (key: CriterionKey) => args.criteria.find((c) => c.key === key);
  const ratio = (key: CriterionKey) => {
    const c = get(key);
    return c && c.score !== null ? c.score / c.max : 1;
  };

  if (args.missedCount > 0) {
    out.push(
      `Address every question before the court. ${args.missedCount} of ${args.totalIssues} issues were never touched: a moot bench invariably notices silence on a ground.`,
    );
  }
  if (ratio("legal-knowledge") < 0.7) {
    out.push(
      "Name the provision before the proposition. A submission that begins with the article or section, and then states what work it does, is far harder to resist than a submission that begins with the conclusion.",
    );
  }
  if (ratio("legal-reasoning") < 0.7) {
    out.push(
      "State the legal test explicitly before applying it, then apply it in the same order. Say \"the test is…, applying it to these facts…, therefore…\".",
    );
  }
  if (ratio("application-of-facts") < 0.7) {
    out.push(
      "Return to the record. Cite the specific fact or document in issue on each point rather than arguing at the level of principle alone.",
    );
  }
  if (ratio("counterarguments") < 0.7) {
    out.push(
      "Answer the point that has just been put to you before moving on. Concede what must be conceded, then explain why it does not decide the case.",
    );
  }
  if (ratio("advocacy-clarity") < 0.7) {
    out.push(
      "Shorten your sentences and remove filler. In a moot, clarity is persuasion: one idea per sentence, and no sentence longer than thirty words.",
    );
  }
  if (ratio("structure") < 0.7) {
    out.push(
      "Signpost the argument. Open by telling the bench how many submissions you will make, then deliver them in that order and close with a distinct prayer.",
    );
  }
  if (ratio("courtroom-communication") < 0.7) {
    out.push(
      "Keep the forms of the court: address the bench correctly, and respond to questions directly rather than through the bench.",
    );
  }
  if (args.userWords < 250 && args.userTurns > 0) {
    out.push(
      "Speak at greater length. Very short submissions do not give the bench enough to assess, and they almost always mean the reasoning was left implicit.",
    );
  }

  return out.slice(0, 7);
}

function methodText(args: {
  criteria: CriterionScore[];
  overall: number;
  scoredMax: number;
  unavailableCriteria: { label: string; reason: string }[];
  metrics: number;
}): string {
  const scoredCount = args.criteria.filter((c) => c.score !== null).length;
  const pct = args.scoredMax ? Math.round((args.overall / args.scoredMax) * 100) : 0;
  const base = `Overall score: ${args.overall} out of ${args.scoredMax} (${pct}%), computed as the total of the ${scoredCount} criteria that could be assessed from this transcript.`;
  if (!args.unavailableCriteria.length) {
    return `${base} All eight criteria were assessed.`;
  }
  return `${base} ${args.unavailableCriteria.length} criterion(s) were not assessed — ${args.unavailableCriteria
    .map((u) => `${u.label}: ${u.reason.replace(/\.$/, "")}`)
    .join("; ")}. No score was awarded for those, and they are excluded from the denominator.`;
}

export function scorecardDisclaimer(): string {
  return SCORECARD_DISCLAIMER;
}

export function engineLabels() {
  return {
    demo: "Demo mode — deterministic rubric, not a language model",
    live: "Live AI evaluation",
  };
}
