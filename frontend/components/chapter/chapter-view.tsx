"use client";

import { type RefObject } from "react";
import { motion } from "framer-motion";
import {
  ArrowLeft,
  ArrowRight,
  ChevronLeft,
  AlertCircle,
  Loader2,
  BookOpen,
  Trash2,
  Upload,
  ImageIcon,
} from "lucide-react";
import { Navbar } from "@/components/layouts/navbar";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { ParagraphRenderer } from "@/components/chapter/paragraph-renderer";
import { ChapterSidebar } from "@/components/chapter/chapter-sidebar";
import { ChapterListSidebar } from "@/components/chapter/chapter-list-sidebar";
import { BookRecommendations } from "@/components/chapter/book-recommendations";
import { ChapterAuthorBar } from "@/components/chapter/chapter-bar";
import { ROUTES, buildBookPath, buildChapterPath } from "@/lib/router";
import type { BookResponse, ChapterResponse, ParagraphResponse } from "@/types/api";

// ─── Props ──────────────────────────────────────────────────────────────

interface ChapterViewProps {
  // Data
  chapter?: ChapterResponse;
  paragraphs: ParagraphResponse[];
  book?: BookResponse;
  prev: ChapterResponse | null;
  next: ChapterResponse | null;
  /** All chapters of the book — used for the owner's chapter-list sidebar.
   *  Empty array for non-owners (the list sidebar is only rendered for owners). */
  allChapters: ChapterResponse[];

  // Query states
  isLoading: boolean;
  chapterError: { title: string; message: string } | null;
  paragraphsError: boolean;
  paragraphsLoading: boolean;
  onRetryParagraphs: () => void;

  // Author mode
  isAuthor: boolean;

  // Upvote (all users)
  upvoted: boolean;
  upvoteCount?: number;
  onUpvote: () => void;
  upvoting: boolean;
  isAuthenticated: boolean;

  // Inline edit (title / summary)
  isEditingChapter: boolean;
  editTitle: string;
  editSummary: string;
  isDirty: boolean;
  onEditTitleChange: (value: string) => void;
  onEditSummaryChange: (value: string) => void;
  onToggleEdit: () => void;
  onSaveChapter: () => void;
  onCancelEdit: () => void;
  updatePending: boolean;

  // Status + delete
  onStatusChange: (status: string) => void;
  onDelete: () => void;
  deleteDialogOpen: boolean;
  onDeleteConfirm: () => void;
  onDeleteDialogChange: (open: boolean) => void;
  deletePending: boolean;
  authorMutating: boolean;

  // Cover opacity (all users)
  coverOpacity: number;
  showCover: boolean;
  onCoverOpacityChange: (opacity: number) => void;
  onToggleCover: () => void;

  // Cover upload/delete (author)
  coverFileInputRef: RefObject<HTMLInputElement | null>;
  onCoverSelect: (file: File) => void;
  onCoverUpload: () => void;
  coverUploadPending: boolean;
  onCoverDelete: () => void;
  coverDeletePending: boolean;

  // Recommendations sidebar
  recommendationsVisible: boolean;
  onRecommendationsToggle: (visible: boolean) => void;
}

// ─── Skeleton + Error (presentational sub-components) ──────────────────

function ChapterViewSkeleton() {
  return (
    <>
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

// ─── Main view ──────────────────────────────────────────────────────────

/**
 * ChapterView — pure PRESENTATIONAL component for the chapter detail page.
 *
 * Receives ALL data + handlers via props from the route's page.tsx
 * (the controller). This component does NOT call useQuery, useMutation,
 * useState, or useEffect — it only renders. This keeps the file focused on
 * layout/UX and lets the controller own the data lifecycle.
 *
 * Render states handled here:
 *   - isLoading → <ChapterViewSkeleton/>
 *   - chapterError → <ChapterViewError/>
 *   - loaded → full chapter layout (header + body + nav + sidebars + dialogs)
 */
export function ChapterView({
  chapter,
  paragraphs,
  book,
  prev,
  next,
  allChapters,
  isLoading,
  chapterError,
  paragraphsError,
  paragraphsLoading,
  onRetryParagraphs,
  isAuthor,
  upvoted,
  upvoteCount,
  onUpvote,
  upvoting,
  isAuthenticated,
  isEditingChapter,
  editTitle,
  editSummary,
  isDirty,
  onEditTitleChange,
  onEditSummaryChange,
  onToggleEdit,
  onSaveChapter,
  onCancelEdit,
  updatePending,
  onStatusChange,
  onDelete,
  deleteDialogOpen,
  onDeleteConfirm,
  onDeleteDialogChange,
  deletePending,
  authorMutating,
  coverOpacity,
  showCover,
  onCoverOpacityChange,
  onToggleCover,
  coverFileInputRef,
  onCoverSelect,
  onCoverUpload,
  coverUploadPending,
  onCoverDelete,
  coverDeletePending,
  recommendationsVisible,
  onRecommendationsToggle,
}: ChapterViewProps) {
  // ── Loading state ──
  if (isLoading) {
    return (
      <>
        <Navbar />
        <main className="flex-1 bg-white dark:bg-zinc-950">
          <ChapterViewSkeleton />
        </main>
      </>
    );
  }

  // ── Error state ──
  if (chapterError || !chapter) {
    return (
      <>
        <Navbar />
        <main className="flex-1 bg-white dark:bg-zinc-950">
          <ChapterViewError
            title={chapterError?.title ?? "Couldn't load chapter"}
            message={
              chapterError?.message ?? "An unexpected error occurred."
            }
          />
        </main>
      </>
    );
  }

  // ── Loaded state ──
  return (
    <>
      <Navbar />
      <ChapterAuthorBar
        isAuthor={isAuthor}
        status={chapter.status}
        isEditing={isEditingChapter}
        isDirty={isDirty}
        mutating={authorMutating}
        upvoted={upvoted}
        upvoteCount={upvoteCount}
        onUpvote={onUpvote}
        upvoting={upvoting}
        isAuthenticated={isAuthenticated}
        hasCover={Boolean(chapter.cover_url)}
        coverOpacity={coverOpacity}
        showCover={showCover}
        onCoverOpacityChange={onCoverOpacityChange}
        onToggleCover={onToggleCover}
        onToggleEdit={onToggleEdit}
        onSaveChapter={onSaveChapter}
        onCancelEdit={onCancelEdit}
        onStatusChange={onStatusChange}
        onDelete={onDelete}
      />
      <main className="flex-1 bg-white dark:bg-zinc-950">
        {/* Chapter header — cover backdrop + order badge + title + summary.
            "Back to Book" lives INSIDE this section (above the cover backdrop)
            so the cover image renders behind it. The breadcrumb uses the same
            max-w-7xl + px container as the author bar → aligns horizontally
            with the "Upvote" button. */}
        <section className="relative overflow-hidden border-b border-zinc-200 dark:border-zinc-800 bg-gradient-to-b from-zinc-50 to-white dark:from-zinc-900 dark:to-zinc-950">
          {chapter.cover_url && showCover && (
            <div
              aria-hidden
              className="absolute inset-0 bg-cover bg-center transition-opacity"
              style={{
                backgroundImage: chapter.cover_url.startsWith("linear-gradient")
                  ? chapter.cover_url
                  : `url(${chapter.cover_url})`,
                opacity: coverOpacity / 100,
              }}
            />
          )}
          {/* "Back to Book" — inside the cover section (z-10, above backdrop),
              same max-w-7xl container as the author bar → left edge aligns
              with the Upvote button. */}
          <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-4">
            <a
              href={buildBookPath(chapter.book_id)}
              className="inline-flex items-center gap-1.5 text-sm text-zinc-500 hover:text-orange-600 dark:hover:text-orange-400 transition-colors"
            >
              <ChevronLeft className="h-4 w-4" />
              Back to book
            </a>
          </div>
          <div className="relative z-10 max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-14">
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

            {/* Title — Input when editing, h1 when not */}
            {isEditingChapter ? (
              <Input
                value={editTitle}
                onChange={(e) => onEditTitleChange(e.target.value)}
                disabled={updatePending}
                className="text-3xl sm:text-4xl font-bold tracking-tight h-auto py-2 text-center"
                placeholder="Chapter title"
              />
            ) : (
              <motion.h1
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
                className="text-balance text-3xl sm:text-4xl font-bold tracking-tight text-center text-zinc-950 dark:text-zinc-50"
              >
                {chapter.title}
              </motion.h1>
            )}

            {/* Summary — Textarea when editing, p when not */}
            {isEditingChapter ? (
              <Textarea
                value={editSummary}
                onChange={(e) => onEditSummaryChange(e.target.value)}
                disabled={updatePending}
                rows={3}
                className="resize-none mt-4 text-base sm:text-lg text-center max-w-2xl mx-auto"
                placeholder="A short summary of this chapter..."
              />
            ) : (
              chapter.summary && (
                <motion.p
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.4, delay: 0.1, ease: [0.22, 1, 0.36, 1] }}
                  className="mt-4 text-base sm:text-lg text-zinc-600 dark:text-zinc-400 leading-relaxed text-center max-w-2xl mx-auto"
                >
                  {chapter.summary}
                </motion.p>
              )
            )}

            {/* Meta row — word count + status */}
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

            {/* Cover controls (author + edit mode only) — upload/delete */}
            {isAuthor && isEditingChapter && (
              <div className="mt-6 flex flex-col gap-2 max-w-md mx-auto">
                <div className="flex items-center justify-between gap-2">
                  {chapter.cover_url ? (
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-8 px-3 text-xs border-rose-200 dark:border-rose-900/50 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/10 hover:border-rose-300 dark:hover:border-rose-700 gap-1.5"
                      onClick={onCoverDelete}
                      disabled={coverDeletePending}
                      title="Remove cover"
                    >
                      {coverDeletePending ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Trash2 className="h-3.5 w-3.5" />
                      )}
                      Remove
                    </Button>
                  ) : (
                    <span />
                  )}

                  <Button
                    size="sm"
                    variant="outline"
                    className="h-8 px-3 text-xs border-zinc-300 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800 gap-1.5"
                    onClick={onCoverUpload}
                    disabled={coverUploadPending}
                    title={chapter.cover_url ? "Replace cover" : "Add cover"}
                  >
                    {coverUploadPending ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : chapter.cover_url ? (
                      <Upload className="h-3.5 w-3.5" />
                    ) : (
                      <ImageIcon className="h-3.5 w-3.5" />
                    )}
                    {chapter.cover_url ? "Replace Cover" : "Add Cover"}
                  </Button>
                  <input
                    ref={coverFileInputRef}
                    type="file"
                    accept="image/*"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) onCoverSelect(file);
                      e.target.value = "";
                    }}
                    className="hidden"
                    aria-hidden
                  />
                </div>
              </div>
            )}
          </div>
        </section>

        {/* Body + nav wrapper — CSS Grid 3-column layout.
            The center column is fixed at 48rem (max-w-3xl = 768px) and the
            two side columns are `1fr` each — they split the remaining space
            equally. This guarantees the main content (paragraphs) is ALWAYS
            centered on the viewport, exactly like the header section above
            (title + summary), regardless of whether sidebars are present.

            - Owner  : left sidebar (chapter list) + main. Right column empty
                      but still takes 1fr — keeps main centered. No right
                      sidebar, no "Next Chapter" button.
            - Reader : left sidebar (author + share) + main + right sidebar
                      (recommendations). "Next Chapter" button at bottom.
            - Mobile : single column (grid-cols-1), sidebars hidden. */}
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-10 sm:py-14 grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_minmax(0,48rem)_minmax(0,1fr)] gap-10 xl:gap-14">
          {/* Left sidebar — right-aligned in its grid column (pushed toward
              center). Owner sees chapter list; reader sees author + share. */}
          <div className="lg:justify-self-end">
            {isAuthor ? (
              <ChapterListSidebar
                chapters={allChapters}
                currentChapterId={chapter.id}
              />
            ) : (
              <ChapterSidebar
                authorName={book?.author_name}
                authorUsername={book?.author_username}
              />
            )}
          </div>

          {/* Main content — the center grid column. Always centered on the
              viewport because both side columns are equal width (1fr). */}
          <div className="w-full flex flex-col gap-10">
            {/* Chapter body — paragraphs rendered by type */}
            <section className="w-full">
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
                  {paragraphs.map((para) => (
                    <ParagraphRenderer key={para.id} paragraph={para} />
                  ))}
                </article>
              )}
            </section>

            {/* Next Chapter navigation — READER ONLY.
                Owner navigates via the chapter-list sidebar (left), so the
                "Next Chapter" button is hidden for owners. */}
            {!isAuthor && (
              <section className="border-t border-zinc-200 dark:border-zinc-800 bg-zinc-50/50 dark:bg-zinc-900/30 -mx-4 sm:-mx-6 lg:-mx-0 px-4 sm:px-6 lg:px-8 rounded-lg lg:rounded-none">
                <div className="w-full py-8 flex justify-center">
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
                    <div className="w-full max-w-[60%] py-4 rounded-lg bg-zinc-100 dark:bg-zinc-800/60 flex items-center justify-center">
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
              </section>
            )}
          </div>

          {/* Right sidebar — book recommendations. READER ONLY.
              Left-aligned in its grid column (pushed toward center).
              Hidden for owners — the chapter-list sidebar replaces it.
              When hidden, this grid column is empty but still takes 1fr,
              keeping the main content centered. */}
          <div className="lg:justify-self-start">
            {!isAuthor && (
              <BookRecommendations
                visible={recommendationsVisible}
                onToggle={onRecommendationsToggle}
              />
            )}
          </div>
        </div>
      </main>

      {/* Delete chapter confirmation */}
      <AlertDialog open={deleteDialogOpen} onOpenChange={onDeleteDialogChange}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete chapter permanently?</AlertDialogTitle>
            <AlertDialogDescription>
              This action cannot be undone. The chapter{" "}
              <strong>&ldquo;{chapter.title}&rdquo;</strong> and all its content
              (paragraphs) will be permanently removed from this book.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deletePending}>
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={onDeleteConfirm}
              disabled={deletePending}
              className="bg-rose-600 hover:bg-rose-700 text-white"
            >
              {deletePending ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Trash2 className="h-3.5 w-3.5" />
              )}
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}