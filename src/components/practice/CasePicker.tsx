"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Badge, Card, EmptyState, Eyebrow, Skeleton, Button } from "@/components/ui/primitives";
import { TextInput } from "@/components/ui/form";
import { Reveal } from "@/components/ui/Reveal";
import { IconArrowRight, IconSearch } from "@/components/ui/Icons";
import type { CaseCategory, Difficulty } from "@/lib/types";
import { cn, difficultyTone, pluralise } from "@/lib/utils";

interface Row {
  slug: string;
  shortTitle: string;
  citation: string;
  year: number;
  primaryCategory: CaseCategory;
  difficulty: Difficulty;
  summary: string;
}

/** Step 1 of the journey: choose the case you want to argue. */
export function CasePicker() {
  const [query, setQuery] = useState("");
  const [debounced, setDebounced] = useState("");
  const [rows, setRows] = useState<Row[] | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const id = window.setTimeout(() => setDebounced(query), 220);
    return () => window.clearTimeout(id);
  }, [query]);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    const params = new URLSearchParams();
    if (debounced.trim()) params.set("q", debounced.trim());
    fetch(`/api/cases?${params.toString()}`, { signal: controller.signal })
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error("failed"))))
      .then((data: { results: Row[] }) => {
        setRows(data.results);
        setLoading(false);
      })
      .catch((err: unknown) => {
        if (err instanceof DOMException && err.name === "AbortError") return;
        setRows([]);
        setLoading(false);
      });
    return () => controller.abort();
  }, [debounced]);

  return (
    <div className="mx-auto w-full max-w-4xl px-4 py-10 sm:px-6 sm:py-14">
      <Reveal variant="up" className="flex flex-col gap-3">
        <Eyebrow>Practice</Eyebrow>
        <h1 className="text-balance text-[2rem] font-semibold leading-[1.1] tracking-[-0.035em] text-primary sm:text-[2.4rem]">
          Choose the case you want to argue
        </h1>
        <p className="max-w-2xl text-pretty text-[0.95rem] leading-relaxed text-secondary">
          Every case opens a full file — facts, parties, issues and provisions — and a courtroom
          where you can argue it.
        </p>
      </Reveal>

      <Reveal variant="up" delay={90} className="relative mt-7">
        <IconSearch className="pointer-events-none absolute left-3.5 top-1/2 size-[17px] -translate-y-1/2 text-tertiary" />
        <TextInput
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search cases"
          aria-label="Search cases"
          className="pl-10"
        />
      </Reveal>

      <div className="mt-5 flex flex-col gap-2.5">
        {rows === null ? (
          Array.from({ length: 5 }).map((_, i) => (
            <Card key={i} className="flex flex-col gap-3">
              <Skeleton className="h-5 w-2/3" />
              <Skeleton className="h-4 w-1/3" />
            </Card>
          ))
        ) : rows.length === 0 ? (
          <EmptyState
            title="No cases match"
            description="Try a different search term, or browse the full Case Library."
            action={
              <Button variant="secondary" onClick={() => setQuery("")}>
                Clear search
              </Button>
            }
          />
        ) : (
          <>
            <p className="text-[0.8rem] text-tertiary" aria-live="polite">
              {loading ? "Searching…" : pluralise(rows.length, "case")}
            </p>
            {rows.map((row, index) => (
              <Reveal key={row.slug} variant="up" delay={Math.min(index, 6) * 60}>
                <Link
                  href={`/practice?case=${row.slug}`}
                  className={cn(
                    "glass group flex items-center gap-4 rounded-2xl p-4 transition-colors duration-200 sm:p-5",
                    "hover:bg-[var(--surface-glass-strong)]",
                  )}
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[0.95rem] font-semibold tracking-[-0.02em] text-primary">
                      {row.shortTitle}
                    </p>
                    <p className="mt-0.5 truncate text-[0.76rem] text-tertiary">
                      {row.citation} · {row.primaryCategory}
                    </p>
                    <div className="mt-2 flex flex-wrap items-center gap-2">
                      <Badge>{row.year}</Badge>
                      <Badge tone={difficultyTone(row.difficulty)}>{row.difficulty}</Badge>
                    </div>
                  </div>
                  <IconArrowRight className="size-4 shrink-0 text-tertiary transition-transform duration-200 group-hover:translate-x-0.5 group-hover:text-secondary" />
                </Link>
              </Reveal>
            ))}
          </>
        )}
      </div>
    </div>
  );
}
