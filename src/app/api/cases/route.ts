import { CASE_CATEGORIES, DIFFICULTIES, type CaseCategory, type Difficulty } from "@/lib/types";
import { categoryCounts, difficultyCounts, searchCases } from "@/lib/cases";
import { ok } from "@/lib/api/http";

/** Search endpoint for the case library. Filters mirror the UI controls. */

export async function GET(request: Request) {
  const url = new URL(request.url);
  const query = url.searchParams.get("q") ?? "";
  const sortParam = url.searchParams.get("sort") ?? "relevance";

  const categories = (url.searchParams.get("category") ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter((s): s is CaseCategory => (CASE_CATEGORIES as readonly string[]).includes(s));

  const difficulties = (url.searchParams.get("difficulty") ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter((s): s is Difficulty => (DIFFICULTIES as readonly string[]).includes(s));

  const sort =
    sortParam === "year-desc" || sortParam === "year-asc" || sortParam === "title"
      ? sortParam
      : "relevance";

  const results = searchCases({ query, categories, difficulties, sort });

  return ok({
    total: results.length,
    results: results.map((c) => ({
      slug: c.slug,
      title: c.title,
      shortTitle: c.shortTitle,
      citation: c.citation,
      year: c.year,
      court: c.court,
      primaryCategory: c.primaryCategory,
      categories: c.categories,
      difficulty: c.difficulty,
      summary: c.summary,
      issues: c.issues.map((i) => i.text),
      estimatedMinutes: c.estimatedMinutes,
      verification: c.verification,
      tags: c.tags,
    })),
    facets: { categories: categoryCounts(), difficulties: difficultyCounts() },
  });
}
