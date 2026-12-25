import { CASES, getCase } from "../cases";
import type { MootCase } from "../types";

/**
 * Legal retrieval layer.
 *
 * This is the retrieval half of the courtroom RAG pipeline. It indexes the
 * verified case corpus into labelled, provenance-carrying chunks and ranks them
 * for a query with BM25. Every chunk keeps the case slug and the source URL of
 * the judgment it came from, so the conversation layer can only ever cite
 * material that exists in the corpus.
 *
 * The index is built once per process from static data, so it is deterministic
 * and cheap: no embedding service or API key is required. Swapping in vector
 * embeddings later means replacing `rank()` only — the chunk shape, provenance
 * and the `retrieve()` contract stay the same.
 */

export type ChunkKind =
  | "material-facts"
  | "parties"
  | "issue"
  | "provision"
  | "argument-framing"
  | "holding"
  | "reasoning"
  | "outcome"
  | "significance"
  | "bench";

export interface LegalChunk {
  id: string;
  caseSlug: string;
  caseTitle: string;
  citation: string;
  year: number;
  kind: ChunkKind;
  /** Human label shown to the model and the user, e.g. "Material facts". */
  label: string;
  text: string;
  /** True when the chunk restates derived practice framing rather than the judgment. */
  derived: boolean;
  sources: string[];
  verificationStatus: "verified" | "unverified";
}

export interface RetrievedChunk extends LegalChunk {
  score: number;
}

const STOPWORDS = new Set([
  "a", "an", "and", "are", "as", "at", "be", "been", "but", "by", "can", "did",
  "do", "does", "for", "from", "had", "has", "have", "he", "her", "his", "how",
  "i", "if", "in", "into", "is", "it", "its", "may", "me", "my", "no", "not",
  "of", "on", "or", "our", "out", "she", "should", "so", "such", "than", "that",
  "the", "their", "them", "then", "there", "these", "they", "this", "those",
  "to", "under", "up", "was", "we", "were", "what", "when", "where", "which",
  "who", "why", "will", "with", "would", "you", "your",
]);

function tokenize(input: string): string[] {
  return input
    .toLowerCase()
    .replace(/[^a-z0-9\u0900-\u097F]+/g, " ")
    .split(" ")
    .map((t) => t.trim())
    .filter((t) => t.length > 1 && !STOPWORDS.has(t))
    .map(stem);
}

/** Very light suffix stripping so "argue/argued/arguments" collapse together. */
function stem(token: string): string {
  if (token.length <= 4) return token;
  for (const suffix of ["ations", "ation", "ements", "ement", "ingly", "edly", "ing", "ies", "ed", "es", "s"]) {
    if (token.endsWith(suffix) && token.length - suffix.length >= 3) {
      return token.slice(0, token.length - suffix.length);
    }
  }
  return token;
}

function chunksForCase(c: MootCase): LegalChunk[] {
  const base = {
    caseSlug: c.slug,
    caseTitle: c.shortTitle,
    citation: c.citation,
    year: c.year,
    sources: c.sources.map((s) => s.url),
    verificationStatus: c.verification.status,
  };

  const out: LegalChunk[] = [];

  out.push({
    ...base,
    id: `${c.slug}:facts`,
    kind: "material-facts",
    label: "Material facts",
    text: c.materialFacts.join(" "),
    derived: false,
  });

  out.push({
    ...base,
    id: `${c.slug}:parties`,
    kind: "parties",
    label: "Parties and posture",
    text: `Petitioner: ${c.parties.petitioner}. Respondent: ${c.parties.respondent}. ${
      c.proceduralPosture ?? ""
    }`.trim(),
    derived: false,
  });

  for (const issue of c.issues) {
    out.push({
      ...base,
      id: `${c.slug}:${issue.id}`,
      kind: "issue",
      label: `Issue (${issue.id})`,
      text: `${issue.text} Provisions engaged: ${issue.provisions.join("; ")}.`,
      derived: false,
    });
  }

  for (const p of c.provisions) {
    out.push({
      ...base,
      id: `${c.slug}:provision:${p.label}`,
      kind: "provision",
      label: `Provision — ${p.label}`,
      text: `${p.label}: ${p.note}`,
      derived: false,
    });
  }

  out.push({
    ...base,
    id: `${c.slug}:arguments-petitioner`,
    kind: "argument-framing",
    label: "Practice framing — petitioner side",
    text: c.argumentFraming.petitioner.join(" "),
    derived: true,
  });

  out.push({
    ...base,
    id: `${c.slug}:arguments-respondent`,
    kind: "argument-framing",
    label: "Practice framing — respondent side",
    text: c.argumentFraming.respondent.join(" "),
    derived: true,
  });

  out.push({
    ...base,
    id: `${c.slug}:holding`,
    kind: "holding",
    label: "Holding",
    text: c.holding,
    derived: false,
  });

  out.push({
    ...base,
    id: `${c.slug}:reasoning`,
    kind: "reasoning",
    label: "Reasoning",
    text: c.reasoning.join(" "),
    derived: false,
  });

  out.push({
    ...base,
    id: `${c.slug}:outcome`,
    kind: "outcome",
    label: "Outcome",
    text: c.outcome,
    derived: false,
  });

  out.push({
    ...base,
    id: `${c.slug}:significance`,
    kind: "significance",
    label: "Significance",
    text: c.significance,
    derived: false,
  });

  if (c.bench) {
    out.push({
      ...base,
      id: `${c.slug}:bench`,
      kind: "bench",
      label: "Bench",
      text: `Bench of ${c.bench.strength} judges: ${c.bench.judges.join(", ")}.`,
      derived: false,
    });
  }

  return out;
}

interface IndexedChunk extends LegalChunk {
  tokens: string[];
  /** Raw term frequency per token. */
  tf: Map<string, number>;
  length: number;
}

let INDEX: IndexedChunk[] | null = null;
let DF: Map<string, number> | null = null;
let AVG_LEN = 0;

function buildIndex(): IndexedChunk[] {
  const chunks: IndexedChunk[] = [];

  for (const c of CASES) {
    for (const chunk of chunksForCase(c)) {
      const tokens = tokenize(`${chunk.label} ${chunk.text} ${chunk.caseTitle}`);
      const tf = new Map<string, number>();
      for (const t of tokens) tf.set(t, (tf.get(t) ?? 0) + 1);
      chunks.push({ ...chunk, tokens, tf, length: tokens.length });
    }
  }
  return chunks;
}

function ensureIndex() {
  if (INDEX) return;
  INDEX = buildIndex();
  DF = new Map();
  let total = 0;
  for (const chunk of INDEX) {
    for (const term of chunk.tf.keys()) DF.set(term, (DF.get(term) ?? 0) + 1);
    total += chunk.length;
  }
  AVG_LEN = INDEX.length ? total / INDEX.length : 1;
}

const K1 = 1.4;
const B = 0.72;

/** BM25 ranking over the corpus. Deterministic and offline. */
export function retrieve(
  query: string,
  options: {
    limit?: number;
    caseSlug?: string;
    includeDerived?: boolean;
  } = {},
): RetrievedChunk[] {
  ensureIndex();
  const { limit = 8, caseSlug, includeDerived = true } = options;
  const chunks = INDEX!;
  const df = DF!;
  const terms = tokenize(query);
  const N = chunks.length;

  const scored: RetrievedChunk[] = [];

  for (const chunk of chunks) {
    if (caseSlug && chunk.caseSlug !== caseSlug) continue;
    if (!includeDerived && chunk.derived) continue;

    let score = 0;
    for (const term of terms) {
      const f = chunk.tf.get(term);
      if (!f) continue;
      const n = df.get(term) ?? 0;
      const idf = Math.log(1 + (N - n + 0.5) / (n + 0.5));
      const denom = f + K1 * (1 - B + (B * chunk.length) / AVG_LEN);
      score += idf * ((f * (K1 + 1)) / denom);
    }

    if (score <= 0 && terms.length) continue;

    scored.push({
      id: chunk.id,
      caseSlug: chunk.caseSlug,
      caseTitle: chunk.caseTitle,
      citation: chunk.citation,
      year: chunk.year,
      kind: chunk.kind,
      label: chunk.label,
      text: chunk.text,
      derived: chunk.derived,
      sources: chunk.sources,
      verificationStatus: chunk.verificationStatus,
      score,
    });
  }

  scored.sort((a, b) => b.score - a.score || a.id.localeCompare(b.id));
  return scored.slice(0, limit);
}

/**
 * Full grounded context for a session, used for the opening turn and as a
 * fallback when a query retrieves nothing useful.
 */
export function caseContext(caseSlug: string, opts: { includeDerived?: boolean } = {}) {
  const c = getCase(caseSlug);
  if (!c) return null;
  const chunks = chunksForCase(c).filter((ch) => opts.includeDerived ?? true);
  return {
    case: c,
    chunks: chunks.map((ch) => ({
      ...ch,
      score: 0,
    })) as RetrievedChunk[],
    sources: c.sources,
    verificationStatus: c.verification.status,
  };
}

/** Chunks for a case with the judgment-dependent material withheld. */
export function blindChunks(caseSlug: string): RetrievedChunk[] {
  const hiddenKinds: ChunkKind[] = ["holding", "reasoning", "outcome", "significance"];
  const ctx = caseContext(caseSlug, { includeDerived: true });
  if (!ctx) return [];
  return ctx.chunks.filter((ch) => !hiddenKinds.includes(ch.kind));
}

export function buildRetrievalPromptContext(chunks: RetrievedChunk[]): string {
  if (!chunks.length) return "No retrieved material.";
  return chunks
    .map((ch, i) => {
      const tag = ch.derived ? "PRACTICE FRAMING (derived, not the judgment)" : "VERIFIED SOURCE";
      return `[${i + 1}] (${tag}) ${ch.caseTitle} — ${ch.label}\n${ch.text}\nSource: ${ch.sources[0] ?? "none"}`;
    })
    .join("\n\n");
}

export function corpusStats() {
  ensureIndex();
  return {
    cases: CASES.length,
    chunks: INDEX!.length,
    terms: DF!.size,
    verifiedCases: CASES.filter((c) => c.verification.status === "verified").length,
  };
}
