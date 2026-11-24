"use client";

import { useQuery } from "@tanstack/react-query";
import { FileText } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { getContinueReading, QK_USER_CONTINUE } from "@/lib/api/users";
import { buildChapterPath } from "@/lib/router";
import type { ContinueReadingEntry } from "@/types/api";

// ─── ContinueReadingRow ────────────────────────────────────────────────────

function ContinueCard({ entry }: { entry: ContinueReadingEntry }) {
  const href = buildChapterPath(entry.chapter_id);
  const isComplete = entry.completed || entry.progress >= 100;
  const progress = Math.max(0, Math.min(100, Math.round(entry.progress)));

  return (
    <a
      href={href}
      className="shrink-0 w-32 sm:w-36 group snap-start flex flex-col gap-1.5"
      aria-label={`Continue reading: ${entry.book_title}, Bab ${entry.chapter_order}`}
    >
      {/* Cover */}
      <div className="aspect-[2/3] rounded-lg overflow-hidden shadow-md relative">
        {entry.book_cover_url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={entry.book_cover_url}
            alt={entry.book_title}
            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
            loading="lazy"
          />
        ) : (
          <div className="w-full h-full flex items-center justify-center text-zinc-300 dark:text-zinc-600 bg-zinc-100 dark:bg-zinc-800">
            <FileText className="h-8 w-8" />
          </div>
        )}
      </div>

      {/* Thin progress bar */}
      <div
        className="h-1 w-full rounded-full bg-zinc-200 dark:bg-zinc-800 overflow-hidden"
        role="progressbar"
        aria-valuenow={progress}
        aria-valuemin={0}
        aria-valuemax={100}
      >
        <div
          className={`h-full rounded-full transition-[width] duration-300 ${
            isComplete
              ? "bg-emerald-500"
              : "bg-zinc-900 dark:bg-zinc-100"
          }`}
          style={{ width: `${progress}%` }}
        />
      </div>

      {/* Chapter order (compact — no chapter title) */}
      <span className="text-xs font-bold text-zinc-950 dark:text-zinc-50 leading-tight">
        Bab {entry.chapter_order}
      </span>
    </a>
  );
}

function SkeletonRow() {
  return (
    <div className="flex gap-1 overflow-hidden">
      {Array.from({ length: 6 }).map((_, i) => (
        <div key={i} className="shrink-0 w-24 sm:w-28 flex flex-col gap-1">
          <Skeleton className="aspect-[2/3] rounded-md" />
          <Skeleton className="h-0.5 w-full rounded-full" />
          <Skeleton className="h-2.5 w-10 rounded" />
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

  // Silent skip on error or empty.
  if (isError) return null;
  const entries = data ?? [];
  if (!isLoading && entries.length === 0) return null;

  return (
    <section className="flex flex-col gap-1.5">
      <p className="text-xs text-zinc-400 dark:text-zinc-500">
        Pick up where you left off
      </p>
      <h2 className="text-base sm:text-lg font-bold text-zinc-950 dark:text-zinc-50">
        Continue Reading
      </h2>
      <div className="flex gap-1 overflow-x-auto pb-2 -mx-1 px-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden snap-x snap-mandatory">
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
