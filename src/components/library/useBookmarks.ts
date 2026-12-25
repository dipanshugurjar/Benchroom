"use client";

import { useCallback, useEffect, useState } from "react";
import { useApp } from "@/components/providers/AppProvider";

/**
 * Bookmark state for the signed-in user, shared by every surface that shows a
 * case card. One hook instance per page keeps the request count to one.
 *
 * Writes are optimistic and rolled back if the server rejects them.
 */
export function useBookmarks() {
  const { user } = useApp();
  const [slugs, setSlugs] = useState<Set<string>>(new Set());
  const [loaded, setLoaded] = useState(false);
  const [pending, setPending] = useState<string | null>(null);

  useEffect(() => {
    if (!user) {
      setSlugs(new Set());
      setLoaded(true);
      return;
    }
    let cancelled = false;
    setLoaded(false);
    fetch("/api/bookmarks", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { bookmarks?: { slug: string }[] } | null) => {
        if (cancelled || !data) return;
        setSlugs(new Set((data.bookmarks ?? []).map((b) => b.slug)));
      })
      .catch(() => {
        /* bookmarks are a convenience; failure just leaves the set empty */
      })
      .finally(() => {
        if (!cancelled) setLoaded(true);
      });
    return () => {
      cancelled = true;
    };
  }, [user]);

  const toggle = useCallback(
    async (slug: string) => {
      if (!user) return false;
      const next = !slugs.has(slug);
      setPending(slug);
      setSlugs((prev) => {
        const copy = new Set(prev);
        if (next) copy.add(slug);
        else copy.delete(slug);
        return copy;
      });
      try {
        const res = await fetch("/api/bookmarks", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ caseSlug: slug, bookmarked: next }),
        });
        if (!res.ok) throw new Error("bookmark write failed");
        return true;
      } catch {
        setSlugs((prev) => {
          const copy = new Set(prev);
          if (next) copy.delete(slug);
          else copy.add(slug);
          return copy;
        });
        return false;
      } finally {
        setPending(null);
      }
    },
    [user, slugs],
  );

  return { slugs, loaded, pending, toggle, signedIn: Boolean(user) };
}
