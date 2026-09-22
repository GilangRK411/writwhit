"use client";

import { useState } from "react";
import { motion } from "framer-motion";
import {
  ArrowRight,
  AlertCircle,
  Loader2,
  BookOpen,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { ParagraphRenderer } from "@/components/chapter/paragraph-renderer";
import { ParagraphCommentTrigger } from "@/components/chapter/paragraph-comment-trigger";
import { ParagraphCommentPanel } from "@/components/chapter/paragraph-comment-panel";
import { buildChapterPath } from "@/lib/router";
import type {
  BookResponse,
  ChapterResponse,
  ParagraphResponse,
} from "@/types/api";

/** Paragraph types that can have comment threads (excludes scene_break). */
function canHaveComments(para: ParagraphResponse): boolean {
  return para.type !== "scene_break";
}

interface ReadingContainerProps {
  chapter: ChapterResponse;
  paragraphs: ParagraphResponse[];
  book?: BookResponse;
  next: ChapterResponse | null;
  paragraphsError: boolean;
  paragraphsLoading: boolean;
  onRetryParagraphs: () => void;
  isAuthor: boolean;
  readMode: boolean;
}

export function ReadingContainer({
  chapter,
  paragraphs,
  book,
  next,
  paragraphsError,
  paragraphsLoading,
  onRetryParagraphs,
  isAuthor,
  readMode,
}: ReadingContainerProps) {
  // ── Paragraph comment sidebar state ──
  const [activeParagraphId, setActiveParagraphId] = useState<string | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);

  function openComments(paragraphId: string) {
    if (sheetOpen) return;
    setActiveParagraphId(paragraphId);
    setSheetOpen(true);
  }

  function handleClose(open: boolean) {
    setSheetOpen(open);
  }

  const activeParagraph =
    paragraphs.find((p) => p.id === activeParagraphId) ?? null;

  // Show comment triggers only for non-authors.
  const showTriggers = !isAuthor;

  return (
    <>
      {/* ── Read Mode dark overlay ──. */}
      {readMode && (
        <div
          className="fixed inset-0 z-30 bg-black/85 pointer-events-none"
          aria-hidden
        />
      )}

      {/* ── Reading container ──. */}
      <div
        className={`relative ${
          readMode
            ? "z-40 mx-auto max-w-3xl my-6 rounded-2xl bg-white dark:bg-zinc-900 ring-1 ring-zinc-200 dark:ring-zinc-700 shadow-2xl px-6 sm:px-10 py-8 sm:py-12"
            : "max-w-3xl mx-auto"
        }`}
      >
        {/* Chapter header — ONLY in Read Mode ──. */}
        {readMode && (
          <div className="text-center mb-8">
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
              className="text-balance text-3xl sm:text-4xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50"
            >
              {chapter.title}
            </motion.h1>

            {/* Summary */}
            {chapter.summary && (
              <motion.p
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.4, delay: 0.1, ease: [0.22, 1, 0.36, 1] }}
                className="mt-4 text-base sm:text-lg text-zinc-600 dark:text-zinc-400 leading-relaxed max-w-2xl mx-auto"
              >
                {chapter.summary}
              </motion.p>
            )}

            {/* Meta row — word count + status */}
            <div className="mt-4 flex items-center justify-center gap-4 text-xs text-zinc-400 dark:text-zinc-500">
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
        )}

        {/* Divider */}
        <div className="flex items-center justify-center my-8">
          <span className="h-px w-16 bg-zinc-200 dark:bg-zinc-800" />
          <span className="mx-3 text-zinc-300 dark:text-zinc-600">❦</span>
          <span className="h-px w-16 bg-zinc-200 dark:bg-zinc-800" />
        </div>

        {/* Paragraph body*/}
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
              onClick={onRetryParagraphs}
            >
              <Loader2 className="h-3.5 w-3.5" />
              Retry
            </Button>
          </div>
        ) : paragraphsLoading ? (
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
            {paragraphs.map((para) => {
              const showTrigger = showTriggers && canHaveComments(para);
              const isActive =
                sheetOpen && para.id === activeParagraphId;

              if (!showTrigger) {
                return (
                  <div
                    key={para.id}
                    data-paragraph-id={para.id}
                    className="paragraph-block"
                  >
                    <ParagraphRenderer paragraph={para} />
                  </div>
                );
              }

              return (
                <div
                  key={para.id}
                  data-paragraph-id={para.id}
                  className="flex gap-2 sm:gap-3 paragraph-block"
                >
                  {/* Paragraph content — flex-1 so it takes the remaining width */}
                  <div className="flex-1 min-w-0">
                    <ParagraphRenderer paragraph={para} />
                  </div>
                  {/* Vertical gutter trigger — self-stretch matches paragraph height */}
                  <ParagraphCommentTrigger
                    paragraphId={para.id}
                    active={isActive}
                    panelOpen={sheetOpen}
                    onOpen={() => openComments(para.id)}
                  />
                </div>
              );
            })}
          </article>
        )}

        {/* Next Chapter navigation. */}
        {!isAuthor && (
          <div className="mt-10 pt-8 border-t border-zinc-200 dark:border-zinc-800 flex justify-center">
            {next ? (
              <Button
                asChild
                className="w-full max-w-sm h-auto py-2.5 px-4 bg-zinc-950 hover:bg-zinc-800 dark:bg-white dark:hover:bg-zinc-200 text-white dark:text-zinc-950 flex flex-col items-center justify-center gap-0.5 rounded-lg transition-colors"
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
              <div className="w-full max-w-sm py-4 rounded-lg bg-zinc-100 dark:bg-zinc-800/60 flex items-center justify-center">
                {book?.is_completed ? (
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
        )}
      </div>

      {/* ── Paragraph comment sidebar (single shared instance) ── */}
      {showTriggers && (
        <ParagraphCommentPanel
          paragraph={activeParagraph}
          open={sheetOpen}
          onOpenChange={handleClose}
        />
      )}
    </>
  );
}
