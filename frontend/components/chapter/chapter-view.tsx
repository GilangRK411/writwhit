"use client";

import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { motion } from "framer-motion";
import {
  ArrowLeft,
  ArrowRight,
  ChevronLeft,
  AlertCircle,
  Loader2,
  BookOpen,
} from "lucide-react";
import { Navbar } from "@/components/layouts/navbar";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import { ParagraphRenderer } from "@/components/chapter/paragraph-renderer";
import { ChapterSidebar } from "@/components/chapter/chapter-sidebar";
import { BookRecommendations } from "@/components/chapter/book-recommendations";
import { getChapter, getChapterParagraphs, listChaptersByBook } from "@/lib/api/chapter";
import { getBook } from "@/lib/api/books";
import { ROUTES, buildBookPath, buildChapterPath } from "@/lib/router";
import { ApiError, type ChapterResponse } from "@/types/api";

interface ChapterViewProps {
  chapterId: string;
}

const SIBLING_PAGE_SIZE = 200;

function ChapterViewSkeleton() {
  return (
    <>
      {/* Cover hero skeleton */}
      <section className="border-b border-zinc-200 dark:border-zinc-800 bg-gradient-to-b from-zinc-50 to-white dark:from-zinc-900 dark:to-zinc-950">
        <div className="max-w-2xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-14">
          <div className="flex flex-col items-center text-center gap-4">
            <Skeleton className="h-5 w-20 rounded-full" />
            <Skeleton className="h-10 sm:h-12 w-3/4" />
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-5/6" />
          </div>
        </div>
      </section>
      {/* Paragraphs skeleton */}
      <section className="max-w-2xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
        <div className="flex flex-col gap-5">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="flex flex-col gap-2">
              <Skeleton className="h-4 w-full" />
              <Skeleton className="h-4 w-full" />
              <Skeleton className="h-4 w-2/3" />
            </div>
          ))}
        </div>
      </section>
    </>
  );
}

function ChapterViewError({
  title,
  message,
}: {
  title: string;
  message: string;
}) {
  return (
    <section className="max-w-2xl mx-auto px-4 sm:px-6 lg:px-8 py-20 sm:py-28">
      <div className="flex flex-col items-center justify-center text-center gap-4">
        <div className="rounded-full bg-orange-100 dark:bg-orange-500/15 p-4">
          <AlertCircle className="h-10 w-10 text-orange-500" />
        </div>
        <div className="space-y-1">
          <h1 className="text-2xl font-bold text-zinc-950 dark:text-zinc-50">
            {title}
          </h1>
          <p className="text-zinc-600 dark:text-zinc-400 max-w-md">{message}</p>
        </div>
        <Button asChild size="sm" variant="ghost">
          <a href={ROUTES.HOME}>
            <ArrowLeft className="h-4 w-4" />
            Back to home
          </a>
        </Button>
      </div>
    </section>
  );
}

function resolvePrevNext(
  allChapters: ChapterResponse[],
  currentChapter: ChapterResponse
): { prev: ChapterResponse | null; next: ChapterResponse | null } {

  const sorted = allChapters
    .slice()
    .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));

  const currentIndex = sorted.findIndex((c) => c.id === currentChapter.id);
  if (currentIndex !== -1) {
    return {
      prev: currentIndex > 0 ? sorted[currentIndex - 1] : null,
      next:
        currentIndex < sorted.length - 1 ? sorted[currentIndex + 1] : null,
    };
  }

  const currentOrder = currentChapter.order ?? 0;
  let prev: ChapterResponse | null = null;
  let next: ChapterResponse | null = null;
  for (const c of sorted) {
    const o = c.order ?? 0;
    if (o < currentOrder && (!prev || (prev.order ?? 0) < o)) {
      prev = c;
    }
    if (o > currentOrder && (!next || (next.order ?? 0) > o)) {
      next = c;
    }
  }
  return { prev, next };
}

export function ChapterView({ chapterId }: ChapterViewProps) {
  // ── Main queries: chapter info + paragraphs (parallel) ──
  const chapterQuery = useQuery({
    queryKey: ["chapter", chapterId],
    queryFn: () => getChapter(chapterId),
    enabled: Boolean(chapterId),
    retry: 1,
    throwOnError: false,
  });

  const paragraphsQuery = useQuery({
    queryKey: ["chapter-paragraphs", chapterId],
    queryFn: () => getChapterParagraphs(chapterId),
    enabled: Boolean(chapterId),
    retry: 1,
    throwOnError: false,
  });
  const chapter = chapterQuery.data;
  const paragraphs = paragraphsQuery.data ?? [];
  const bookId = chapter?.book_id ?? "";
  const siblingsQuery = useQuery({
    queryKey: ["chapters", bookId],
    queryFn: () => listChaptersByBook(bookId, 1, SIBLING_PAGE_SIZE),
    enabled: Boolean(bookId) && Boolean(chapter),
    retry: 1,
    throwOnError: false,
  });
  const bookQuery = useQuery({
    queryKey: ["book", bookId],
    queryFn: () => getBook(bookId),
    enabled: Boolean(bookId) && Boolean(chapter),
    retry: 1,
    throwOnError: false,
  });

  const { prev, next } = useMemo(() => {
    if (!chapter || !siblingsQuery.data) {
      return { prev: null, next: null };
    }
    return resolvePrevNext(siblingsQuery.data.items, chapter);
  }, [chapter, siblingsQuery.data]);
  const [recommendationsVisible, setRecommendationsVisible] = useState(true);
  if (
    (chapterQuery.isLoading || paragraphsQuery.isLoading) &&
    !chapterQuery.isError
  ) {
    return (
      <>
        <Navbar />
        <main className="flex-1 bg-white dark:bg-zinc-950">
          <ChapterViewSkeleton />
        </main>
      </>
    );
  }

  // Chapter error (404 / backend down).
  if (chapterQuery.isError || !chapter) {
    const err = chapterQuery.error;
    const apiError = err instanceof ApiError ? err : null;
    const notFound =
      (apiError && (apiError.code === 404 || apiError.status === 404)) || false;
    const backendDown = (apiError && apiError.code === 0) || false;

    return (
      <>
        <Navbar />
        <main className="flex-1 bg-white dark:bg-zinc-950">
          <ChapterViewError
            title={
              notFound
                ? "Chapter not found"
                : backendDown
                ? "Backend not reachable"
                : "Couldn't load chapter"
            }
            message={
              notFound
                ? "The chapter you're looking for doesn't exist or has been removed."
                : backendDown
                ? "Make sure your Go backend is running on port 8080, then retry."
                : apiError?.message || "An unexpected error occurred."
            }
          />
        </main>
      </>
    );
  }

  const paragraphsError = paragraphsQuery.isError;

  return (
    <>
      <Navbar />
      <main className="flex-1 bg-white dark:bg-zinc-950">
        {/* Chapter header — cover image (if any) + order badge + title + summary */}
        <section className="relative overflow-hidden border-b border-zinc-200 dark:border-zinc-800 bg-gradient-to-b from-zinc-50 to-white dark:from-zinc-900 dark:to-zinc-950">
          {/* Cover image as a faint backdrop (if provided) */}
          {chapter.cover_url && (
            <div
              aria-hidden
              className="absolute inset-0 -z-0 opacity-10 bg-cover bg-center"
              style={{
                backgroundImage: chapter.cover_url.startsWith("linear-gradient")
                  ? chapter.cover_url
                  : `url(${chapter.cover_url})`,
              }}
            />
          )}
          <div
            className={`relative z-10 mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-14 transition-[max-width] duration-300 ${
              recommendationsVisible ? "max-w-3xl" : "max-w-4xl"
            }`}
          >
            {/* Breadcrumb back to book */}
            <div className="mb-6">
              <a
                href={buildBookPath(chapter.book_id)}
                className="inline-flex items-center gap-1.5 text-sm text-zinc-500 hover:text-orange-600 dark:hover:text-orange-400 transition-colors"
              >
                <ChevronLeft className="h-4 w-4" />
                Back to book
              </a>
            </div>

            {/* Chapter order badge */}
            <div className="flex items-center justify-center mb-3">
              <Badge
                variant="secondary"
                className="bg-orange-100 dark:bg-orange-500/15 text-orange-700 dark:text-orange-400 border-0 font-medium"
              >
                <BookOpen className="h-3 w-3" />
                Chapter {chapter.order}
              </Badge>
            </div>

            {/* Title */}
            <motion.h1
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
              className="text-balance text-3xl sm:text-4xl font-bold tracking-tight text-center text-zinc-950 dark:text-zinc-50"
            >
              {chapter.title}
            </motion.h1>

            {/* Summary */}
            {chapter.summary && (
              <motion.p
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.4, delay: 0.1, ease: [0.22, 1, 0.36, 1] }}
                className="mt-4 text-base sm:text-lg text-zinc-600 dark:text-zinc-400 leading-relaxed text-center max-w-2xl mx-auto"
              >
                {chapter.summary}
              </motion.p>
            )}

            {/* Meta row — word count + status (author-visible drafts etc.) */}
            <div className="mt-6 flex items-center justify-center gap-4 text-xs text-zinc-400 dark:text-zinc-500">
              {chapter.word_count != null && chapter.word_count > 0 && (
                <span>{chapter.word_count.toLocaleString()} words</span>
              )}
              {chapter.status && chapter.status !== "published" && (
                <Badge
                  variant="outline"
                  className="text-[10px] h-5 font-normal capitalize border-zinc-300 dark:border-zinc-700 text-zinc-500 dark:text-zinc-400"
                >
                  {String(chapter.status)}
                </Badge>
              )}
            </div>
          </div>
        </section>

        {/* Body + nav wrapper — three-column layout on xl screens. */}
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-10 sm:py-14 flex flex-col lg:flex-row gap-10 xl:gap-14 justify-center">
          {/* Left sidebar — author profile + share buttons */}
          <ChapterSidebar
            authorName={bookQuery.data?.author_name}
            authorUsername={bookQuery.data?.author_username}
          />

          {/* Main content column. */}
          <div
            className={`flex-1 min-w-0 w-full mx-auto flex flex-col gap-10 transition-[max-width] duration-300 ${
              recommendationsVisible ? "max-w-3xl" : "max-w-4xl"
            }`}
          >
            {/* Chapter body — paragraphs rendered by type */}
            <section className="w-full">
              {/* Divider between header and body */}
              <div className="flex items-center justify-center mb-8">
                <span className="h-px w-16 bg-zinc-200 dark:bg-zinc-800" />
                <span className="mx-3 text-zinc-300 dark:text-zinc-600">❦</span>
                <span className="h-px w-16 bg-zinc-200 dark:bg-zinc-800" />
              </div>

              {paragraphsError ? (
                <div className="flex flex-col items-center justify-center gap-3 py-12 text-center">
                  <AlertCircle className="h-8 w-8 text-orange-500" />
                  <p className="text-sm font-medium text-zinc-700 dark:text-zinc-200">
                    Couldn&apos;t load this chapter&apos;s content
                  </p>
                  <Button
                    variant="outline"
                    size="sm"
                    className="border-zinc-300 dark:border-zinc-700"
                    onClick={() => paragraphsQuery.refetch()}
                  >
                    <Loader2 className="h-3.5 w-3.5" />
                    Retry
                  </Button>
                </div>
              ) : paragraphsQuery.isLoading ? (
                <div className="flex flex-col gap-5">
                  {Array.from({ length: 5 }).map((_, i) => (
                    <div key={i} className="flex flex-col gap-2">
                      <Skeleton className="h-4 w-full" />
                      <Skeleton className="h-4 w-full" />
                      <Skeleton className="h-4 w-2/3" />
                    </div>
                  ))}
                </div>
              ) : paragraphs.length === 0 ? (
                <div className="flex flex-col items-center justify-center gap-3 py-12 text-center">
                  <div className="rounded-full bg-zinc-100 dark:bg-zinc-900 p-4">
                    <BookOpen className="h-8 w-8 text-zinc-400" />
                  </div>
                  <p className="text-sm font-medium text-zinc-700 dark:text-zinc-200">
                    This chapter has no content yet
                  </p>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    The author hasn&apos;t added any paragraphs.
                  </p>
                </div>
              ) : (
                <article className="flex flex-col gap-5">
                  {paragraphs.map((para) => (
                    <ParagraphRenderer key={para.id} paragraph={para} />
                  ))}
                </article>
              )}
            </section>

            {/* Next Chapter navigation */}
            <section className="border-t border-zinc-200 dark:border-zinc-800 bg-zinc-50/50 dark:bg-zinc-900/30 -mx-4 sm:-mx-6 lg:-mx-0 px-4 sm:px-6 lg:px-8 rounded-lg lg:rounded-none">
              <div className="w-full py-8">
                {next ? (
                  <Button
                    asChild
                    className="w-full h-auto py-2.5 px-4 bg-zinc-950 hover:bg-zinc-800 dark:bg-white dark:hover:bg-zinc-200 text-white dark:text-zinc-950 flex flex-col items-center justify-center gap-0.5 rounded-lg transition-colors"
                  >
                    <a href={buildChapterPath(next.id)}>
                      <span className="flex items-center gap-1.5 text-[10px] uppercase tracking-[0.2em] font-semibold opacity-80">
                        Next Chapter
                        <ArrowRight className="h-3 w-3" />
                      </span>
                      <span className="text-sm font-semibold line-clamp-1 max-w-full">
                        {next.title}
                      </span>
                    </a>
                  </Button>
                ) : (
                  /* End-of-book state — button replaced by a status message. */
                  <div className="w-full py-4 rounded-lg bg-zinc-100 dark:bg-zinc-800/60 flex items-center justify-center">
                    {bookQuery.data?.is_completed ? (
                      <p className="text-sm font-semibold text-zinc-700 dark:text-zinc-200 text-center px-4">
                        Congratulations, you&apos;re done it!
                      </p>
                    ) : (
                      <p className="text-sm font-semibold text-zinc-500 dark:text-zinc-400 text-center px-4">
                        Coming Soon
                      </p>
                    )}
                  </div>
                )}
              </div>
            </section>
          </div>

          {/* Right sidebar */}
          <BookRecommendations
            visible={recommendationsVisible}
            onToggle={setRecommendationsVisible}
          />
        </div>
      </main>
    </>
  );
}
