import { Suspense } from "react";
import type { Metadata } from "next";
import { CaseLibrary } from "@/components/library/CaseLibrary";
import { Card, Skeleton } from "@/components/ui/primitives";

export const metadata: Metadata = {
  title: "Case Library",
  description:
    "Browse landmark Supreme Court of India judgments by area of law, difficulty and year, and practise any case against an AI courtroom opponent.",
};

function LibraryFallback() {
  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-10 sm:px-6 sm:py-14">
      <Skeleton className="h-8 w-64" />
      <Skeleton className="mt-4 h-5 w-full max-w-xl" />
      <Card className="mt-8">
        <Skeleton className="h-11 w-full" />
        <Skeleton className="mt-4 h-8 w-3/4" />
      </Card>
      <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: 6 }).map((_, i) => (
          <Card key={i} className="flex flex-col gap-4">
            <Skeleton className="h-5 w-24" />
            <Skeleton className="h-6 w-4/5" />
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-3/4" />
          </Card>
        ))}
      </div>
    </div>
  );
}

export default function CasesPage() {
  return (
    <Suspense fallback={<LibraryFallback />}>
      <CaseLibrary />
    </Suspense>
  );
}
