"use client";

import { Button, ButtonLink } from "@/components/ui/primitives";
import { IconBookmark, IconBookmarkFilled, IconGavel } from "@/components/ui/Icons";
import { cn } from "@/lib/utils";
import { useBookmarks } from "./useBookmarks";

/**
 * Bookmark control and the primary entry point into practice for a single case.
 */
export function CaseActions({
  slug,
  shortTitle,
  practiceHref,
}: {
  slug: string;
  shortTitle: string;
  practiceHref: string;
}) {
  const bookmarks = useBookmarks();
  const bookmarked = bookmarks.slugs.has(slug);

  return (
    <div className="flex flex-wrap items-center gap-3">
      <ButtonLink href={practiceHref} size="lg">
        <IconGavel className="size-[18px]" />
        Practise this case
      </ButtonLink>
      <Button
        variant="secondary"
        size="lg"
        aria-pressed={bookmarked}
        disabled={bookmarks.pending === slug}
        onClick={() => {
          if (!bookmarks.signedIn) {
            window.location.href = `/signin?next=${encodeURIComponent(`/cases/${slug}`)}`;
            return;
          }
          void bookmarks.toggle(slug);
        }}
      >
        <span className={cn(bookmarked && "text-[var(--accent)]")}>
          {bookmarked ? (
            <IconBookmarkFilled className="size-[18px]" />
          ) : (
            <IconBookmark className="size-[18px]" />
          )}
        </span>
        {bookmarked ? "Bookmarked" : "Bookmark"}
        <span className="sr-only"> {shortTitle}</span>
      </Button>
    </div>
  );
}
