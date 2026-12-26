"""Legal retrieval layer.

The retrieval half of the courtroom RAG pipeline. It indexes the verified case
corpus into labelled, provenance-carrying chunks and ranks them for a query with
BM25. Every chunk keeps the case slug and the source URL of the judgment it came
from, so the conversation layer can only ever cite material that exists in the
corpus. Mirrors `src/lib/legal/retrieval.ts`.
"""

from __future__ import annotations

import math
import re
from typing import Any

from ..data import CASES, get_case

STOPWORDS = {
    "a", "an", "and", "are", "as", "at", "be", "been", "but", "by", "can", "did",
    "do", "does", "for", "from", "had", "has", "have", "he", "her", "his", "how",
    "i", "if", "in", "into", "is", "it", "its", "may", "me", "my", "no", "not",
    "of", "on", "or", "our", "out", "she", "should", "so", "such", "than", "that",
    "the", "their", "them", "then", "there", "these", "they", "this", "those",
    "to", "under", "up", "was", "we", "were", "what", "when", "where", "which",
    "who", "why", "will", "with", "would", "you", "your",
}

_TOKEN_RE = re.compile(r"[^a-z0-9\u0900-\u097F]+")
_SUFFIXES = ["ations", "ation", "ements", "ement", "ingly", "edly", "ing", "ies", "ed", "es", "s"]

HIDDEN_KINDS = {"holding", "reasoning", "outcome", "significance"}

K1 = 1.4
B = 0.72


def _stem(token: str) -> str:
    if len(token) <= 4:
        return token
    for suffix in _SUFFIXES:
        if token.endswith(suffix) and len(token) - len(suffix) >= 3:
            return token[: len(token) - len(suffix)]
    return token


def tokenize(text: str) -> list[str]:
    lowered = text.lower()
    parts = _TOKEN_RE.sub(" ", lowered).split()
    return [_stem(p) for p in parts if len(p) > 1 and p not in STOPWORDS]


def chunks_for_case(c: dict[str, Any]) -> list[dict[str, Any]]:
    slug = c["slug"]
    base = {
        "caseSlug": slug,
        "caseTitle": c["shortTitle"],
        "citation": c["citation"],
        "year": c["year"],
        "sources": [s["url"] for s in c.get("sources", [])],
        "verificationStatus": c.get("verification", {}).get("status", "unverified"),
    }
    out: list[dict[str, Any]] = []

    out.append({**base, "id": f"{slug}:facts", "kind": "material-facts",
                "label": "Material facts", "text": " ".join(c.get("materialFacts", [])),
                "derived": False})
    out.append({
        **base, "id": f"{slug}:parties", "kind": "parties",
        "label": "Parties and posture",
        "text": (
            f"Petitioner: {c['parties']['petitioner']}. "
            f"Respondent: {c['parties']['respondent']}. "
            f"{c.get('proceduralPosture', '')}"
        ).strip(),
        "derived": False,
    })

    for issue in c.get("issues", []):
        out.append({
            **base, "id": f"{slug}:{issue['id']}", "kind": "issue",
            "label": f"Issue ({issue['id']})",
            "text": f"{issue['text']} Provisions engaged: {'; '.join(issue.get('provisions', []))}.",
            "derived": False,
        })

    for p in c.get("provisions", []):
        out.append({**base, "id": f"{slug}:provision:{p['label']}", "kind": "provision",
                    "label": f"Provision — {p['label']}", "text": f"{p['label']}: {p['note']}",
                    "derived": False})

    framing = c.get("argumentFraming", {})
    out.append({**base, "id": f"{slug}:arguments-petitioner", "kind": "argument-framing",
                "label": "Practice framing — petitioner side",
                "text": " ".join(framing.get("petitioner", [])), "derived": True})
    out.append({**base, "id": f"{slug}:arguments-respondent", "kind": "argument-framing",
                "label": "Practice framing — respondent side",
                "text": " ".join(framing.get("respondent", [])), "derived": True})

    out.append({**base, "id": f"{slug}:holding", "kind": "holding", "label": "Holding",
                "text": c.get("holding", ""), "derived": False})
    out.append({**base, "id": f"{slug}:reasoning", "kind": "reasoning", "label": "Reasoning",
                "text": " ".join(c.get("reasoning", [])), "derived": False})
    out.append({**base, "id": f"{slug}:outcome", "kind": "outcome", "label": "Outcome",
                "text": c.get("outcome", ""), "derived": False})
    out.append({**base, "id": f"{slug}:significance", "kind": "significance",
                "label": "Significance", "text": c.get("significance", ""), "derived": False})

    bench = c.get("bench")
    if bench:
        out.append({**base, "id": f"{slug}:bench", "kind": "bench", "label": "Bench",
                    "text": f"Bench of {bench['strength']} judges: {', '.join(bench.get('judges', []))}.",
                    "derived": False})

    return out


class _Index:
    def __init__(self) -> None:
        self.chunks: list[dict[str, Any]] = []
        self.df: dict[str, int] = {}
        self.avg_len: float = 1.0
        total = 0
        for c in CASES:
            for chunk in chunks_for_case(c):
                tokens = tokenize(f"{chunk['label']} {chunk['text']} {chunk['caseTitle']}")
                tf: dict[str, int] = {}
                for t in tokens:
                    tf[t] = tf.get(t, 0) + 1
                self.chunks.append({**chunk, "tokens": tokens, "tf": tf, "length": len(tokens)})
                total += len(tokens)
        for chunk in self.chunks:
            for term in chunk["tf"]:
                self.df[term] = self.df.get(term, 0) + 1
        self.avg_len = (total / len(self.chunks)) if self.chunks else 1.0


_INDEX: _Index | None = None


def _index() -> _Index:
    global _INDEX
    if _INDEX is None:
        _INDEX = _Index()
    return _INDEX


def retrieve(
    query: str,
    *,
    limit: int = 8,
    case_slug: str | None = None,
    include_derived: bool = True,
) -> list[dict[str, Any]]:
    idx = _index()
    terms = tokenize(query)
    n = len(idx.chunks)
    scored: list[dict[str, Any]] = []

    for chunk in idx.chunks:
        if case_slug and chunk["caseSlug"] != case_slug:
            continue
        if not include_derived and chunk["derived"]:
            continue

        score = 0.0
        for term in terms:
            f = chunk["tf"].get(term)
            if not f:
                continue
            df = idx.df.get(term, 0)
            idf = math.log(1 + (n - df + 0.5) / (df + 0.5))
            denom = f + K1 * (1 - B + (B * chunk["length"]) / idx.avg_len)
            score += idf * ((f * (K1 + 1)) / denom)

        if score <= 0 and terms:
            continue

        scored.append({
            "id": chunk["id"], "caseSlug": chunk["caseSlug"], "caseTitle": chunk["caseTitle"],
            "citation": chunk["citation"], "year": chunk["year"], "kind": chunk["kind"],
            "label": chunk["label"], "text": chunk["text"], "derived": chunk["derived"],
            "sources": chunk["sources"], "verificationStatus": chunk["verificationStatus"],
            "score": score,
        })

    scored.sort(key=lambda c: (-c["score"], c["id"]))
    return scored[:limit]


def case_context(case_slug: str, include_derived: bool = True) -> dict[str, Any] | None:
    c = get_case(case_slug)
    if not c:
        return None
    chunks = [ch for ch in chunks_for_case(c) if include_derived or not ch["derived"]]
    return {
        "case": c,
        "chunks": [{**ch, "score": 0.0} for ch in chunks],
        "sources": c.get("sources", []),
        "verificationStatus": c.get("verification", {}).get("status", "unverified"),
    }


def blind_chunks(case_slug: str) -> list[dict[str, Any]]:
    ctx = case_context(case_slug, include_derived=True)
    if not ctx:
        return []
    return [ch for ch in ctx["chunks"] if ch["kind"] not in HIDDEN_KINDS]


def build_retrieval_prompt_context(chunks: list[dict[str, Any]]) -> str:
    if not chunks:
        return "No retrieved material."
    blocks = []
    for i, ch in enumerate(chunks):
        tag = "PRACTICE FRAMING (derived, not the judgment)" if ch["derived"] else "VERIFIED SOURCE"
        source = ch["sources"][0] if ch.get("sources") else "none"
        blocks.append(f"[{i + 1}] ({tag}) {ch['caseTitle']} — {ch['label']}\n{ch['text']}\nSource: {source}")
    return "\n\n".join(blocks)


def corpus_stats() -> dict[str, int]:
    idx = _index()
    return {
        "cases": len(CASES),
        "chunks": len(idx.chunks),
        "terms": len(idx.df),
        "verifiedCases": sum(1 for c in CASES if c.get("verification", {}).get("status") == "verified"),
    }
