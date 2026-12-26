"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Button, Card, EmptyState, Eyebrow, Skeleton } from "@/components/ui/primitives";
import { Select, Switch, TextInput } from "@/components/ui/form";
import { Reveal } from "@/components/ui/Reveal";
import { IconClose, IconSearch } from "@/components/ui/Icons";
import { CASE_CATEGORIES, DIFFICULTIES, type CaseCategory, type Difficulty } from "@/lib/types";
import { cn, pluralise } from "@/lib/utils";
import { CaseCard, type CaseCardData } from "./CaseCard";
import { useBookmarks } from "./useBookmarks";

type Sort = "relevance" | "year-desc" | "year-asc" | "title";

const SORTS: { value: Sort; label: string }[] = [
  { value: "relevance", label: "Most relevant" },
  { value: "year-desc", label: "Newest first" },
  { value: "year-asc", label: "Oldest first" },
  { value: "title", label: "Title A–Z" },
];

interface ApiCase extends Omit<CaseCardData, "verified"> {
  verification: { status: "verified" | "unverified" };
}

interface ApiResponse {
  total: number;
  results: ApiCase[];
  facets: { categories: Record<string, number>; difficulties: Record<string, number> };
}

function parseList(value: string | null): string[] {
  return (value ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

function FilterChip({
  active,
  onClick,
  children,
  count,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
  count?: number;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[0.78rem] font-medium transition-colors duration-200",
        active
          ? "border-[color-mix(in_oklab,var(--accent)_45%,transparent)] bg-[var(--accent-soft)] text-primary"
          : "border-hairline text-secondary hover:border-hairline-strong hover:text-primary",
      )}
    >
      {children}
      {typeof count === "number" ? (
        <span className="text-[0.7rem] tabular-nums text-tertiary">{count}</span>
      ) : null}
    </button>
  );
}

export function CaseLibrary() {
  const searchParams = useSearchParams();
  const bookmarks = useBookmarks();

  const [query, setQuery] = useState(() => searchParams.get("q") ?? "");
  const [categories, setCategories] = useState<string[]>(() => parseList(searchParams.get("category")));
  const [difficulties, setDifficulties] = useState<string[]>(() => parseList(searchParams.get("difficulty")));
  const [sort, setSort] = useState<Sort>(() => {
    const raw = searchParams.get("sort");
    return SORTS.some((s) => s.value === raw) ? (raw as Sort) : "relevance";
  });
  const [bookmarkedOnly, setBookmarkedOnly] = useState(() => searchParams.get("saved") === "1");

  const [debouncedQuery, setDebouncedQuery] = useState(query);
  const [data, setData] = useState<ApiResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const firstLoad = useRef(true);

  // Debounce typing so the library filters without a request per keystroke.
  useEffect(() => {
    const id = window.setTimeout(() => setDebouncedQuery(query), 220);
    return () => window.clearTimeout(id);
  }, [query]);

  // Keep the URL in step with the filters so a view can be shared or reloaded.
  useEffect(() => {
    const params = new URLSearchParams();
    if (debouncedQuery.trim()) params.set("q", debouncedQuery.trim());
    if (categories.length) params.set("category", categories.join(","));
    if (difficulties.length) params.set("difficulty", difficulties.join(","));
    if (sort !== "relevance") params.set("sort", sort);
    if (bookmarkedOnly) params.set("saved", "1");
    const qs = params.toString();
    window.history.replaceState(null, "", qs ? `?${qs}` : window.location.pathname);
  }, [debouncedQuery, categories, difficulties, sort, bookmarkedOnly]);

  // Restore filters when the user navigates back or forward.
  useEffect(() => {
    function onPop() {
      const params = new URLSearchParams(window.location.search);
      setQuery(params.get("q") ?? "");
      setCategories(parseList(params.get("category")));
      setDifficulties(parseList(params.get("difficulty")));
      const raw = params.get("sort");
      setSort(SORTS.some((s) => s.value === raw) ? (raw as Sort) : "relevance");
      setBookmarkedOnly(params.get("saved") === "1");
    }
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);

    const params = new URLSearchParams();
    if (debouncedQuery.trim()) params.set("q", debouncedQuery.trim());
    if (categories.length) params.set("category", categories.join(","));
    if (difficulties.length) params.set("difficulty", difficulties.join(","));
    if (sort !== "relevance") params.set("sort", sort);

    fetch(`/api/cases?${params.toString()}`, { signal: controller.signal })
      .then((res) => {
        if (!res.ok) throw new Error("The case library could not be loaded.");
        return res.json() as Promise<ApiResponse>;
      })
      .then((payload) => {
        setData(payload);
        setLoading(false);
        firstLoad.current = false;
      })
      .catch((err: unknown) => {
        if (err instanceof DOMException && err.name === "AbortError") return;
        setError("The case library could not be loaded. Check your connection and try again.");
        setLoading(false);
      });

    return () => controller.abort();
  }, [debouncedQuery, categories, difficulties, sort]);

  const results = useMemo(() => {
    const list = data?.results ?? [];
    const mapped: CaseCardData[] = list.map((c) => ({ ...c, verified: c.verification.status === "verified" }));
    if (!bookmarkedOnly) return mapped;
    return mapped.filter((c) => bookmarks.slugs.has(c.slug));
  }, [data, bookmarkedOnly, bookmarks.slugs]);

  const activeFilters =
    (query.trim() ? 1 : 0) +
    categories.length +
    difficulties.length +
    (bookmarkedOnly ? 1 : 0) +
    (sort !== "relevance" ? 1 : 0);

  function clearAll() {
    setQuery("");
    setCategories([]);
    setDifficulties([]);
    setSort("relevance");
    setBookmarkedOnly(false);
  }

  function toggleIn(list: string[], setList: (next: string[]) => void, value: string) {
    setList(list.includes(value) ? list.filter((v) => v !== value) : [...list, value]);
  }

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-10 sm:px-6 sm:py-14">
      <Reveal variant="up" className="flex flex-col gap-3">
        <Eyebrow>Case Library</Eyebrow>
        <h1 className="text-balance text-[2rem] font-semibold leading-[1.1] tracking-[-0.035em] text-primary sm:text-[2.5rem]">
          Landmark Indian judgments
        </h1>
        <p className="max-w-2xl text-pretty text-[0.95rem] leading-relaxed text-secondary">
          Practice against the cases that shaped Indian law. Every entry is transcribed from
          sources that were retrieved and checked, and lists them on its own page.
        </p>
      </Reveal>

      {/* Controls */}
      <Reveal variant="up" delay={90}>
        <Card className="mt-8 flex flex-col gap-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <IconSearch className="pointer-events-none absolute left-3.5 top-1/2 size-[17px] -translate-y-1/2 text-tertiary" />
            <TextInput
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search by case, citation, provision or issue"
              aria-label="Search cases"
              className="pl-10"
            />
          </div>
          <div className="sm:w-52">
            <Select
              value={sort}
              onChange={(e) => setSort(e.target.value as Sort)}
              aria-label="Sort cases"
            >
              {SORTS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </Select>
          </div>
        </div>

        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="mr-1 text-[0.72rem] font-semibold uppercase tracking-[0.13em] text-tertiary">
              Area
            </span>
            {CASE_CATEGORIES.map((category) => (
              <FilterChip
                key={category}
                active={categories.includes(category)}
                onClick={() =>
                  toggleIn(categories, setCategories, category as CaseCategory)
                }
                count={data?.facets.categories[category]}
              >
                {category}
              </FilterChip>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <span className="mr-1 text-[0.72rem] font-semibold uppercase tracking-[0.13em] text-tertiary">
              Level
            </span>
            {DIFFICULTIES.map((difficulty) => (
              <FilterChip
                key={difficulty}
                active={difficulties.includes(difficulty)}
                onClick={() =>
                  toggleIn(difficulties, setDifficulties, difficulty as Difficulty)
                }
                count={data?.facets.difficulties[difficulty]}
              >
                {difficulty}
              </FilterChip>
            ))}
          </div>
        </div>

        <div className="flex flex-col gap-4 border-t border-hairline pt-4 sm:flex-row sm:items-center sm:justify-between">
          <Switch
            id="bookmarked-only"
            checked={bookmarkedOnly}
            onChange={setBookmarkedOnly}
            label="Bookmarked only"
            description={
              bookmarks.signedIn
                ? "Show only the cases you have saved."
                : "Sign in to save cases and filter by them."
            }
            disabled={!bookmarks.signedIn}
          />
          {activeFilters > 0 ? (
            <Button variant="ghost" size="sm" onClick={clearAll}>
              <IconClose className="size-4" />
              Clear filters
            </Button>
          ) : null}
        </div>
      </Card>
      </Reveal>

      {/* Results */}
      <Reveal variant="up" className="mt-6 flex items-baseline justify-between gap-4">
        <p className="text-[0.82rem] text-tertiary" aria-live="polite">
          {loading
            ? "Searching the library…"
            : `${pluralise(results.length, "case")}${bookmarkedOnly ? " saved" : ""}`}
        </p>
      </Reveal>

      {error ? (
        <EmptyState
          className="mt-6"
          title="Something went wrong"
          description={error}
          action={
            <Button variant="secondary" onClick={() => setSort((s) => s)}>
              Try again
            </Button>
          }
        />
      ) : loading && firstLoad.current ? (
        <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <Card key={i} className="flex flex-col gap-4">
              <Skeleton className="h-5 w-24" />
              <Skeleton className="h-6 w-4/5" />
              <Skeleton className="h-4 w-full" />
              <Skeleton className="h-4 w-3/4" />
              <Skeleton className="h-16 w-full" />
            </Card>
          ))}
        </div>
      ) : results.length === 0 ? (
        <EmptyState
          className="mt-6"
          title={bookmarkedOnly ? "No bookmarked cases match" : "No cases match your filters"}
          description={
            bookmarkedOnly
              ? "You have not saved any case that matches the current filters. Clear the filters or bookmark a case."
              : "Try a different search term, or clear the filters to see the whole library."
          }
          action={
            activeFilters > 0 ? (
              <Button variant="secondary" onClick={clearAll}>
                Clear filters
              </Button>
            ) : null
          }
        />
      ) : (
        <div
          className={cn(
            "mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3",
            loading && "opacity-60 transition-opacity",
          )}
        >
          {results.map((c, index) => (
            <Reveal key={c.slug} variant="up" delay={(index % 3) * 80} className="h-full">
              <CaseCard
                data={c}
                bookmarked={bookmarks.slugs.has(c.slug)}
                signedIn={bookmarks.signedIn}
                pending={bookmarks.pending === c.slug}
                onToggleBookmark={bookmarks.toggle}
              />
            </Reveal>
          ))}
        </div>
      )}
    </div>
  );
}
