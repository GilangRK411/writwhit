"use client";

import { useQuery } from "@tanstack/react-query";
import { ArrowRight, BookOpen, Check, FileText } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { getContinueReading, QK_USER_CONTINUE } from "@/lib/api/users";
import { buildChapterPath } from "@/lib/router";
import { cn } from "@/lib/utils";
import type { ContinueReadingEntry } from "@/types/api";

// ─── ContinueReadingRow ────────────────────────────────────────────────────

function ContinueCard({ entry }: { entry: ContinueReadingEntry }) {
  const href = buildChapterPath(entry.chapter_id);
  const isComplete = entry.completed || entry.progress >= 100;
  const progress = Math.max(0, Math.min(100, Math.round(entry.progress)));

  return (
    <a
      href={href}
      className="group flex w-36 shrink-0 snap-start flex-col gap-2 sm:w-40"
      aria-label={`Continue reading: ${entry.book_title}, chapter ${entry.chapter_order}`}
    >
      {/* Cover with progress chip + hover continue affordance */}
      <div className="relative aspect-[2/3] overflow-hidden rounded-lg shadow-md ring-1 ring-black/5 transition-shadow duration-300 group-hover:shadow-lg">
        {entry.book_cover_url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={entry.book_cover_url}
            alt={entry.book_title}
            loading="lazy"
            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center bg-zinc-100 text-zinc-300 dark:bg-zinc-800 dark:text-zinc-600">
            <FileText className="h-8 w-8" />
          </div>
        )}

        {/* Progress chip */}
        <span className="absolute right-1.5 top-1.5 inline-flex items-center gap-1 rounded-full bg-zinc-950/70 px-1.5 py-0.5 text-[10px] font-semibold text-white backdrop-blur-sm">
          {isComplete && <Check className="h-3 w-3 text-emerald-400" />}
          {progress}%
        </span>

        {/* Hover overlay */}
        <div className="absolute inset-0 flex items-end justify-center bg-zinc-950/0 pb-3 opacity-0 transition-all duration-300 group-hover:bg-zinc-950/40 group-hover:opacity-100">
          <span className="inline-flex items-center gap-1 rounded-full bg-white/95 px-3 py-1 text-xs font-semibold text-zinc-900 shadow">
            Continue
            <ArrowRight className="h-3 w-3" />
          </span>
        </div>
      </div>

      {/* Progress bar — brand orange while reading, green when finished */}
      <div
        className="h-1 w-full overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-800"
        role="progressbar"
        aria-valuenow={progress}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={`Progress: ${progress}%`}
      >
        <div
          className={cn(
            "h-full rounded-full transition-[width] duration-300",
            isComplete ? "bg-emerald-500" : "bg-orange-500"
          )}
          style={{ width: `${progress}%` }}
        />
      </div>

      {/* Context: book title first, chapter second */}
      <div className="flex min-w-0 flex-col gap-0.5">
        <span className="truncate text-sm font-semibold leading-snug text-zinc-900 transition-colors group-hover:text-orange-600 dark:text-zinc-100 dark:group-hover:text-orange-400">
          {entry.book_title}
        </span>
        <span className="text-xs text-zinc-500 dark:text-zinc-400">
          Chapter {entry.chapter_order}
        </span>
      </div>
    </a>
  );
}

function SkeletonRow() {
  return (
    <div className="flex gap-4 overflow-hidden">
      {Array.from({ length: 6 }).map((_, i) => (
        <div key={i} className="flex w-36 shrink-0 flex-col gap-2 sm:w-40">
          <Skeleton className="aspect-[2/3] w-full rounded-lg" />
          <Skeleton className="h-1 w-full rounded-full" />
          <Skeleton className="h-4 w-4/5 rounded" />
          <Skeleton className="h-3 w-1/2 rounded" />
        </div>
      ))}
    </div>
  );
}

export function ContinueReadingRow() {
  const { data, isLoading, isError } = useQuery({
    queryKey: QK_USER_CONTINUE,
    queryFn: getContinueReading,
    staleTime: 30_000,
    retry: 1,
    throwOnError: false,
  });

  // Silent skip on error.
  if (isError) return null;

  const entries = data ?? [];

  // Empty (not error): a small, honest CTA instead of a silently missing shelf.
  if (!isLoading && entries.length === 0) {
    return (
      <section id="continue-reading" className="flex scroll-mt-24 flex-col gap-3">
        <h2 className="text-lg font-bold text-zinc-950 dark:text-zinc-50 sm:text-xl">
          Continue Reading
        </h2>
        <div className="flex flex-col gap-3 rounded-xl border border-dashed border-zinc-300 px-4 py-3.5 dark:border-zinc-700 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <span className="rounded-full bg-orange-100 p-2 text-orange-600 dark:bg-orange-500/15 dark:text-orange-400">
              <BookOpen className="h-4 w-4" />
            </span>
            <p className="text-sm text-zinc-600 dark:text-zinc-400">
              Nothing in progress yet — start a story and pick up right where you left off.
            </p>
          </div>
          <a
            href="#popular"
            className="shrink-0 text-sm font-semibold text-orange-600 transition-colors hover:text-orange-700 dark:text-orange-400 dark:hover:text-orange-300"
          >
            Browse stories
          </a>
        </div>
      </section>
    );
  }

  return (
    <section id="continue-reading" className="flex scroll-mt-24 flex-col gap-3">
      <p className="text-sm text-zinc-500 dark:text-zinc-400">Pick up where you left off</p>
      <h2 className="text-lg font-bold text-zinc-950 dark:text-zinc-50 sm:text-xl">
        Continue Reading
      </h2>
      <div className="-mx-1 flex snap-x gap-4 overflow-x-auto px-1 pb-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {isLoading ? (
          <SkeletonRow />
        ) : (
          entries.map((entry) => (
            <ContinueCard
              key={`${entry.chapter_id}-${entry.book_id}`}
              entry={entry}
            />
          ))
        )}
      </div>
    </section>
  );
}
