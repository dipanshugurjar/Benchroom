"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import type { CaseCategory, Difficulty, MootCase } from "@/lib/types";
import { Badge, ButtonLink, Card } from "@/components/ui/primitives";
import { IconBookmark, IconBookmarkFilled, IconCheck, IconClock } from "@/components/ui/Icons";
import { cn, difficultyTone, formatDurationWords } from "@/lib/utils";

export interface CaseCardData {
  slug: string;
  shortTitle: string;
  citation: string;
  year: number;
  court: string;
  primaryCategory: CaseCategory;
  difficulty: Difficulty;
  summary: string;
  issues: string[];
  estimatedMinutes: number;
  verified: boolean;
}

export function caseCardData(c: MootCase): CaseCardData {
  return {
    slug: c.slug,
    shortTitle: c.shortTitle,
    citation: c.citation,
    year: c.year,
    court: c.court,
    primaryCategory: c.primaryCategory,
    difficulty: c.difficulty,
    summary: c.summary,
    issues: c.issues.map((i) => i.text),
    estimatedMinutes: c.estimatedMinutes,
    verified: c.verification.status === "verified",
  };
}

export function CaseCard({
  data,
  bookmarked = false,
  signedIn = false,
  pending = false,
  onToggleBookmark,
  className,
}: {
  data: CaseCardData;
  bookmarked?: boolean;
  signedIn?: boolean;
  pending?: boolean;
  onToggleBookmark?: (slug: string) => void;
  className?: string;
}) {
  const router = useRouter();
  const href = `/cases/${data.slug}`;

  function handleBookmark() {
    if (!signedIn) {
      router.push(`/signin?next=${encodeURIComponent(href)}`);
      return;
    }
    onToggleBookmark?.(data.slug);
  }

  return (
    <Card
      className={cn("flex h-full flex-col gap-4 transition-transform duration-300", className)}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <Badge>{data.year}</Badge>
          <span className="text-[0.72rem] font-medium uppercase tracking-[0.1em] text-tertiary">
            {data.primaryCategory}
          </span>
        </div>
        <button
          type="button"
          onClick={handleBookmark}
          disabled={pending}
          aria-pressed={bookmarked}
          aria-label={
            bookmarked
              ? `Remove ${data.shortTitle} from bookmarks`
              : `Bookmark ${data.shortTitle}`
          }
          title={signedIn ? "Bookmark this case" : "Sign in to bookmark cases"}
          className={cn(
            "-mr-1.5 -mt-1 grid size-8 shrink-0 place-items-center rounded-full transition-colors duration-200",
            bookmarked
              ? "text-[var(--accent)]"
              : "text-tertiary hover:bg-[var(--surface-sunken)] hover:text-secondary",
            pending && "opacity-50",
          )}
        >
          {bookmarked ? (
            <IconBookmarkFilled className="size-[17px]" />
          ) : (
            <IconBookmark className="size-[17px]" />
          )}
        </button>
      </div>

      <div className="flex flex-col gap-2">
        <h3 className="text-[1.02rem] font-semibold leading-snug tracking-[-0.02em] text-primary">
          <Link
            href={href}
            className="transition-colors hover:text-[color-mix(in_oklab,var(--accent)_78%,var(--text-primary))]"
          >
            {data.shortTitle}
          </Link>
        </h3>
        <p className="text-[0.75rem] text-tertiary">
          {data.citation} · {data.court}
        </p>
        <p className="text-pretty text-[0.85rem] leading-relaxed text-secondary">
          {data.summary}
        </p>
      </div>

      {data.issues.length ? (
        <div className="flex flex-col gap-1.5 rounded-xl bg-[var(--surface-sunken)] px-3.5 py-3">
          <span className="text-[0.68rem] font-semibold uppercase tracking-[0.13em] text-tertiary">
            Key issues
          </span>
          <ul className="flex flex-col gap-1">
            {data.issues.slice(0, 2).map((issue) => (
              <li
                key={issue}
                className="line-clamp-2 text-[0.8rem] leading-relaxed text-secondary"
              >
                {issue}
              </li>
            ))}
            {data.issues.length > 2 ? (
              <li className="text-[0.75rem] text-tertiary">
                +{data.issues.length - 2} more
              </li>
            ) : null}
          </ul>
        </div>
      ) : null}

      <div className="mt-auto flex flex-wrap items-center justify-between gap-3 pt-1">
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone={difficultyTone(data.difficulty)}>{data.difficulty}</Badge>
          <span className="inline-flex items-center gap-1.5 text-[0.75rem] text-tertiary">
            <IconClock className="size-3.5" />
            {formatDurationWords(data.estimatedMinutes * 60)}
          </span>
          {data.verified ? (
            <span
              className="inline-flex items-center gap-1 text-[0.72rem] text-tertiary"
              title="Built from sources listed on the case page"
            >
              <IconCheck className="size-3.5 text-[var(--accent)]" />
              Source-checked
            </span>
          ) : (
            <Badge tone="caution">Unverified</Badge>
          )}
        </div>
        <ButtonLink href={href} variant="quiet" size="sm">
          View Case
        </ButtonLink>
      </div>
    </Card>
  );
}
