"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { motion } from "framer-motion";
import { AlertCircle, ChevronUp, Clock, FileText, Lock, Inbox } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Separator } from "@/components/ui/separator";
import { listChaptersByBook } from "@/lib/api/chapter";
import { ApiError, type ChapterResponse, type ChapterStatus } from "@/types/api";

function formatNumber(n?: number) {
  if (!n && n !== 0) return "0";
  if (n >= 1000) return `${(n / 1000).toFixed(1).replace(/\.0$/, "")}k`;
  return String(n);
}

function formatWordCount(n?: number) {
  if (!n && n !== 0) return "0 words";
  if (n >= 1000) return `${(n / 1000).toFixed(1).replace(/\.0$/, "")}k words`;
  return `${n} words`;
}

function formatDate(iso?: string | null) {
  if (!iso) return null;
  try {
    return new Date(iso).toLocaleDateString(undefined, {
      year: "numeric",
      month: "short",
      day: "numeric",
    });
  } catch {
    return null;
  }
}

/**
 * Status badge for a chapter row.
 * - Published → emerald
 * - Draft → zinc
 * - Archived → rose
 */
function StatusBadge({ status }: { status?: ChapterStatus | string }) {
  if (!status) return null;
  const s = String(status).toLowerCase();
  if (s === "published") {
    return (
      <Badge
        variant="secondary"
        className="bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-400 font-normal"
      >
        Published
      </Badge>
    );
  }
  if (s === "draft") {
    return (
      <Badge
        variant="secondary"
        className="bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400 font-normal"
      >
        <Lock className="h-3 w-3" />
        Draft
      </Badge>
    );
  }
  if (s === "archived") {
    return (
      <Badge
        variant="secondary"
        className="bg-rose-100 text-rose-700 dark:bg-rose-500/15 dark:text-rose-400 font-normal"
      >
        Archived
      </Badge>
    );
  }
  return (
    <Badge variant="secondary" className="font-normal">
      {status}
    </Badge>
  );
}

function ChapterRow({
  chapter,
  index,
}: {
  chapter: ChapterResponse;
  index: number;
}) {
  const published = formatDate(chapter.published_at ?? chapter.created_at);
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-40px" }}
      transition={{
        duration: 0.3,
        ease: [0.22, 1, 0.36, 1],
        delay: Math.min(index * 0.03, 0.3),
      }}
    >
      <Link
        href={`/chapters/${chapter.id}`}
        className="group flex items-center gap-3 sm:gap-4 p-3 sm:p-4 rounded-lg hover:bg-zinc-50 dark:hover:bg-zinc-900 transition-colors"
      >
        {/* Order number */}
        <div className="shrink-0 flex flex-col items-center justify-center w-12 sm:w-14 h-12 sm:h-14 rounded-md bg-zinc-100 dark:bg-zinc-900 text-zinc-500 dark:text-zinc-400 group-hover:bg-orange-100 dark:group-hover:bg-orange-500/15 group-hover:text-orange-600 dark:group-hover:text-orange-400 transition-colors font-semibold text-sm sm:text-base">
          {String(chapter.order ?? index + 1).padStart(2, "0")}
        </div>

        {/* Title + meta */}
        <div className="flex-1 min-w-0 flex flex-col gap-0.5">
          <div className="flex items-center gap-2 flex-wrap">
            <h3 className="font-semibold text-zinc-900 dark:text-zinc-100 group-hover:text-orange-600 dark:group-hover:text-orange-500 transition-colors line-clamp-1">
              {chapter.title}
            </h3>
            <StatusBadge status={chapter.status} />
          </div>
          {chapter.summary && (
            <p className="text-sm text-zinc-500 dark:text-zinc-400 line-clamp-1">
              {chapter.summary}
            </p>
          )}
          <div className="flex items-center gap-3 text-xs text-zinc-400 dark:text-zinc-500">
            <span className="inline-flex items-center gap-1">
              <FileText className="h-3 w-3" />
              {formatWordCount(chapter.word_count)}
            </span>
            {published && (
              <span className="inline-flex items-center gap-1">
                <Clock className="h-3 w-3" />
                {published}
              </span>
            )}
          </div>
        </div>

        {/* Upvotes */}
        <div className="shrink-0 flex flex-col items-center justify-center text-zinc-400 dark:text-zinc-500 group-hover:text-orange-600 dark:group-hover:text-orange-400 transition-colors min-w-[3rem]">
          <ChevronUp className="h-4 w-4" />
          <span className="text-xs font-medium">
            {formatNumber(chapter.upvote_count)}
          </span>
        </div>
      </Link>
    </motion.div>
  );
}

function ChapterRowSkeleton() {
  return (
    <div className="flex items-center gap-3 sm:gap-4 p-3 sm:p-4 rounded-lg">
      <Skeleton className="shrink-0 w-12 sm:w-14 h-12 sm:h-14 rounded-md" />
      <div className="flex-1 flex flex-col gap-2">
        <Skeleton className="h-4 w-2/3" />
        <Skeleton className="h-3 w-full" />
        <Skeleton className="h-3 w-1/3" />
      </div>
      <Skeleton className="shrink-0 w-12 h-10" />
    </div>
  );
}

function ChapterListSkeleton() {
  return (
    <div className="flex flex-col gap-1">
      {Array.from({ length: 5 }).map((_, i) => (
        <ChapterRowSkeleton key={i} />
      ))}
    </div>
  );
}

function ErrorState({
  message,
  onRetry,
}: {
  message: string;
  onRetry: () => void;
}) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 py-16 text-center">
      <AlertCircle className="h-10 w-10 text-orange-500" />
      <div>
        <p className="text-zinc-700 dark:text-zinc-200 font-medium">
          Couldn&apos;t load chapters
        </p>
        <p className="text-sm text-zinc-500 dark:text-zinc-400 mt-1 max-w-sm">
          {message}
        </p>
      </div>
      <Button
        variant="outline"
        size="sm"
        className="mt-2 border-zinc-300 dark:border-zinc-700 hover:-translate-y-0.5 transition-all"
        onClick={onRetry}
      >
        Retry
      </Button>
    </div>
  );
}

function EmptyState() {
  return (
    <div className="flex flex-col items-center justify-center gap-3 py-16 text-center">
      <div className="rounded-full bg-zinc-100 dark:bg-zinc-900 p-4">
        <Inbox className="h-8 w-8 text-zinc-400 dark:text-zinc-500" />
      </div>
      <div>
        <p className="text-zinc-700 dark:text-zinc-200 font-medium">
          No chapters published yet
        </p>
        <p className="text-sm text-zinc-500 dark:text-zinc-400 mt-1 max-w-sm">
          The author hasn&apos;t added any chapters to this story yet. Check back
          later.
        </p>
      </div>
    </div>
  );
}

export function ChapterList({ bookId }: { bookId: string }) {
  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ["chapters", bookId],
    queryFn: () => listChaptersByBook(bookId, 1, 100),
    retry: 1,
    throwOnError: false,
  });

  if (isLoading) return <ChapterListSkeleton />;

  if (isError) {
    const err = error instanceof ApiError ? error : null;
    const message =
      err?.code === 0
        ? "Backend not reachable. Make sure your Go backend is running on port 8080."
        : err?.message || "Something went wrong.";
    return <ErrorState message={message} onRetry={() => refetch()} />;
  }

  const chapters = (data?.items ?? [])
    .slice()
    .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));

  if (chapters.length === 0) return <EmptyState />;

  return (
    <div className="flex flex-col">
      <Separator className="bg-zinc-200 dark:bg-zinc-800" />
      {chapters.map((chapter, i) => (
        <div key={chapter.id}>
          <ChapterRow chapter={chapter} index={i} />
          <Separator className="bg-zinc-100 dark:bg-zinc-800/60" />
        </div>
      ))}
    </div>
  );
}
