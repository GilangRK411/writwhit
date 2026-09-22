"use client";

import { useQuery } from "@tanstack/react-query";
import { motion } from "framer-motion";
import { BookOpen, FileText, Check } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import {
  getContinueReading,
  QK_USER_CONTINUE,
} from "@/lib/api/users";
import type { ContinueReadingEntry } from "@/types/api";
import { buildChapterPath } from "@/lib/router";
import { cn } from "@/lib/utils";

// ─── ContinueReadingSection ───────────────────────────────────────────────
export function ContinueReadingSection() {
  const { data, isLoading, isError } = useQuery({
    queryKey: QK_USER_CONTINUE,
    queryFn: getContinueReading,
    staleTime: 30_000,
    retry: 1,
    throwOnError: false,
  });

  if (isError) return null;

  const entries = data ?? [];

  if (!isLoading && entries.length === 0) {
    return (
      <section className="mt-8">
        <div className="flex items-center gap-2 mb-4">
          <BookOpen className="h-5 w-5 text-orange-500" />
          <h2 className="text-lg sm:text-xl font-bold text-zinc-950 dark:text-zinc-50">
            Continue Reading
          </h2>
        </div>
        <div className="flex flex-col items-center justify-center gap-3 py-12 text-center rounded-xl border border-dashed border-zinc-200 dark:border-zinc-800">
          <div className="rounded-full bg-zinc-100 dark:bg-zinc-900 p-4">
            <BookOpen className="h-8 w-8 text-zinc-400" />
          </div>
          <p className="text-sm font-medium text-zinc-700 dark:text-zinc-200">
            Belum ada chapter yang dibaca
          </p>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 max-w-sm">
            Mulai baca cerita untuk melihatnya di sini. Kamu bisa lanjut dari
            titik terakhir kapan saja.
          </p>
        </div>
      </section>
    );
  }

  return (
    <section className="mt-8">
      {/* ── Section header ── */}
      <div className="flex items-center gap-2 mb-4">
        <BookOpen className="h-5 w-5 text-orange-500" />
        <h2 className="text-lg sm:text-xl font-bold text-zinc-950 dark:text-zinc-50">
          Continue Reading
        </h2>
        {!isLoading && entries.length > 0 && (
          <span className="text-sm text-zinc-400 dark:text-zinc-500">
            ({entries.length})
          </span>
        )}
      </div>

      {/* ── Horizontal scrollable card row ── */}
      {isLoading ? (
        <ContinueReadingSkeleton />
      ) : (
        <div
          className="flex gap-4 overflow-x-auto pb-2 -mx-1 px-1 snap-x snap-mandatory [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          {entries.map((entry, i) => (
            <ContinueReadingCard
              key={`${entry.chapter_id}-${entry.book_id}`}
              entry={entry}
              index={i}
            />
          ))}
        </div>
      )}
    </section>
  );
}

// ─── ContinueReadingCard ──────────────────────────────────────────────────
function ContinueReadingCard({
  entry,
  index,
}: {
  entry: ContinueReadingEntry;
  index: number;
}) {
  const isCompleted = entry.completed || entry.progress >= 100;
  const progress = Math.max(0, Math.min(100, Math.round(entry.progress)));
  const cover = entry.book_cover_url;

  return (
    <motion.a
      href={buildChapterPath(entry.chapter_id)}
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25, delay: Math.min(index * 0.05, 0.3) }}
      className="shrink-0 w-36 sm:w-40 snap-start group flex flex-col gap-2"
      aria-label={`${isCompleted ? "Sudah dibaca" : "Lanjut baca"}: ${entry.book_title}, Bab ${entry.chapter_order}: ${entry.chapter_title}`}
    >
      {/* ── Book cover (portrait 2:3) ── */}
      <div className="relative w-full aspect-[2/3] rounded-lg overflow-hidden border border-zinc-200 dark:border-zinc-800 bg-zinc-100 dark:bg-zinc-800 shadow-sm group-hover:shadow-md transition-shadow">
        {cover ? (
          <img
            src={cover}
            alt={entry.book_title}
            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
            loading="lazy"
          />
        ) : (
          <div className="w-full h-full flex items-center justify-center text-zinc-300 dark:text-zinc-600">
            <FileText className="h-8 w-8" />
          </div>
        )}

        {/* Completed badge overlay (top-right) */}
        {isCompleted && (
          <div className="absolute top-2 right-2 flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-emerald-500/95 text-white text-[10px] font-semibold shadow-sm backdrop-blur-sm">
            <Check className="h-2.5 w-2.5" />
            Selesai
          </div>
        )}
      </div>

      {/* ── Progress bar ── */}
      <div
        className="h-1 w-full rounded-full bg-zinc-200 dark:bg-zinc-800 overflow-hidden"
        role="progressbar"
        aria-valuenow={progress}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={`Progress: ${progress}%`}
      >
        <div
          className={cn(
            "h-full rounded-full transition-[width] duration-300",
            isCompleted
              ? "bg-emerald-500"
              : "bg-zinc-900 dark:bg-zinc-100"
          )}
          style={{ width: `${progress}%` }}
        />
      </div>

      {/* ── Text content ── */}
      <div className="flex flex-col gap-0.5 px-0.5">
        {/* Status label */}
        <span
          className={cn(
            "text-[11px] italic",
            isCompleted
              ? "text-emerald-600 dark:text-emerald-400"
              : "text-zinc-500 dark:text-zinc-400"
          )}
        >
          {isCompleted ? "Sudah dibaca" : "Berlanjut"}
        </span>

        {/* Chapter order */}
        <span className="text-sm font-bold text-zinc-950 dark:text-zinc-50">
          Bab {entry.chapter_order}
        </span>

        {/* Chapter title (truncated) */}
        <span className="text-xs text-zinc-400 dark:text-zinc-500 line-clamp-1 leading-tight">
          {entry.chapter_title}
        </span>
      </div>
    </motion.a>
  );
}

// ─── Skeleton ─────────────────────────────────────────────────────────────
function ContinueReadingSkeleton() {
  return (
    <div className="flex gap-4 overflow-hidden pb-2">
      {Array.from({ length: 4 }).map((_, i) => (
        <div key={i} className="shrink-0 w-36 sm:w-40 flex flex-col gap-2">
          <Skeleton className="w-full aspect-[2/3] rounded-lg" />
          <Skeleton className="h-1 w-full rounded-full" />
          <div className="flex flex-col gap-1 px-0.5">
            <Skeleton className="h-3 w-16" />
            <Skeleton className="h-4 w-12" />
            <Skeleton className="h-3 w-full" />
          </div>
        </div>
      ))}
    </div>
  );
}
