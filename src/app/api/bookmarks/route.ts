import { z } from "zod";
import { getCurrentUser } from "@/lib/auth/session";
import { listBookmarks, setBookmark } from "@/lib/db/repo";
import { getCase } from "@/lib/cases";
import { badRequest, ok, readJson, serverError, unauthorized } from "@/lib/api/http";

export const dynamic = "force-dynamic";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return unauthorized();

  try {
    const bookmarks = await listBookmarks(user.id);
    return ok({
      bookmarks: bookmarks
        .map((b) => {
          const c = getCase(b.caseSlug);
          return c
            ? {
                slug: c.slug,
                shortTitle: c.shortTitle,
                citation: c.citation,
                year: c.year,
                primaryCategory: c.primaryCategory,
                difficulty: c.difficulty,
                summary: c.summary,
                bookmarkedAt: b.createdAt,
              }
            : null;
        })
        .filter(Boolean),
    });
  } catch (err) {
    return serverError(err, "bookmark list");
  }
}

const schema = z.object({
  caseSlug: z.string().min(1, "A case is required."),
  bookmarked: z.boolean(),
});

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return unauthorized();

  const parsed = await readJson(request, schema);
  if (!parsed.ok) return parsed.response;

  const { caseSlug, bookmarked } = parsed.data;
  if (!getCase(caseSlug)) return badRequest("That case is not in the Benchroom library.");

  try {
    const result = await setBookmark(user.id, caseSlug, bookmarked);
    return ok(result);
  } catch (err) {
    return serverError(err, "bookmark write");
  }
}
