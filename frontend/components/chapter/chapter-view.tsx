"use client";

import { type RefObject, useState, useRef, useCallback } from "react";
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
import { ChapterProgressBar } from "@/components/chapter/chapter-progress-bar";
import { ReadingContainer } from "@/components/chapter/reading-container";
import { ChapterCommentSection } from "@/components/chapter/chapter-comment-section";
import { ParagraphEditor } from "@/components/chapter/paragraph-editor";
import { CheckpointPanel } from "@/components/chapter/checkpoint-panel";
import { useReadingProgress } from "@/hooks/use-reading-progress";
import { ROUTES, buildBookPath, buildChapterPath } from "@/lib/router";
import type { BookResponse, ChapterResponse, ParagraphResponse, EditableBlock, ChapterCheckpointResponse } from "@/types/api";
import { useQuery } from "@tanstack/react-query";
import { getLatestCheckpoint, QK_CHECKPOINT_LATEST } from "@/lib/api/checkpoint";

// ─── Props ──────────────────────────────────────────────────────────────

interface ChapterViewProps {
  // Data
  chapter?: ChapterResponse;
  paragraphs: ParagraphResponse[];
  book?: BookResponse;
  prev: ChapterResponse | null;
  next: ChapterResponse | null;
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

  // Create chapter from sidebar (author)
  onCreateChapter: (title: string) => void;
  createChapterPending: boolean;

  // Edit content (paragraph editor)
  isEditingContent: boolean;
  onToggleEditContent: () => void;
  onSaveParagraphs: (data: {
    title: string;
    summary: string;
    blocks: EditableBlock[];
  }) => Promise<void>;
  onCancelContent: () => void;
  onExitContent: () => void;
  onSaveContent: () => void;
  savingParagraphs: boolean;
  onImageUpload: (
    chapterId: string,
    file: File,
    order: number,
    existingParagraphId?: string
  ) => Promise<string>;
  onCoverUploadFile: (file: File) => Promise<void>;
  onCoverDeleteFile: () => Promise<void>;
  onDeleteParagraph: (paragraphId: string) => Promise<void>;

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
  onCreateChapter,
  createChapterPending,
  isEditingContent,
  onToggleEditContent,
  onSaveParagraphs,
  onCancelContent,
  onExitContent,
  onSaveContent,
  savingParagraphs,
  onImageUpload,
  onCoverUploadFile,
  onCoverDeleteFile,
  onDeleteParagraph,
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
  const saveContentHandlerRef = useRef<(() => void) | null>(null);
  const cancelAutosaveRef = useRef<(() => void) | null>(null);
  const [contentDirty, setContentDirty] = useState(false);
  const [readMode, setReadMode] = useState(false);
  const [liveWordCount, setLiveWordCount] = useState(0);
  const [revertingAll, setRevertingAll] = useState(false);
  const revertAllHandlerRef = useRef<(() => Promise<void>) | null>(null);
  const restoreHandlerRef = useRef<((cp: ChapterCheckpointResponse) => Promise<void>) | null>(null);
  const [checkpointPanelOpen, setCheckpointPanelOpen] = useState(false);

  // ── Reading progress (non-author + authenticated only) ──
  const progressEnabled =
    !isAuthor && isAuthenticated && Boolean(chapter?.id);
  const { progress: readingProgress } = useReadingProgress({
    chapterId: chapter?.id ?? "",
    paragraphs,
    enabled: progressEnabled,
  });

  // ── Latest checkpoint (for "Last saved" indicator) ──
  const { data: latestCheckpoint } = useQuery({
    queryKey: QK_CHECKPOINT_LATEST(chapter?.id ?? ""),
    queryFn: () => getLatestCheckpoint(chapter!.id),
    enabled: Boolean(chapter?.id) && isAuthor && isEditingContent,
    staleTime: 30_000,
    refetchInterval: 30_000,
    retry: 0,
    throwOnError: false,
  });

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

  // ── Cover opacity override during edit mode ──
  const effectiveCoverOpacity = isEditingChapter ? 50 : coverOpacity;

  // ── Loaded state ──
  return (
    <>
      {/* Main Navbar. */}
      {!readMode && !isEditingContent && <Navbar />}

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
        isEditingContent={isEditingContent}
        onToggleEditContent={onToggleEditContent}
        onSaveContent={() => saveContentHandlerRef.current?.()}
        onCancelContent={() => {
          cancelAutosaveRef.current?.();
          onCancelContent();
        }}
        onExitContent={() => {
          cancelAutosaveRef.current?.();
          onExitContent();
        }}
        savingContent={savingParagraphs}
        contentDirty={contentDirty}
        readMode={readMode}
        onToggleReadMode={() => setReadMode((v) => !v)}
        chapterOrder={chapter.order}
        wordCount={isEditingContent ? liveWordCount : (chapter.word_count ?? 0)}
        chapterId={chapter.id}
        onRevertAllChanges={async () => {
          await revertAllHandlerRef.current?.();
        }}
        revertingAll={revertingAll}
        onOpenCheckpoints={() => setCheckpointPanelOpen(true)}
        lastSavedAt={latestCheckpoint?.created_at}
      />

      {/* Reading progress bar. */}
      {progressEnabled && (
        <ChapterProgressBar
          progress={readingProgress}
          stickyTopClass={readMode ? "top-12" : "top-28"}
        />
      )}

      <main className="flex-1 bg-white dark:bg-zinc-950">
        {readMode && !isAuthor ? (
          /* ── Read Mode layout ── */
          <div className="py-6">
            <ReadingContainer
              chapter={chapter}
              paragraphs={paragraphs}
              book={book}
              next={next}
              paragraphsError={paragraphsError}
              paragraphsLoading={paragraphsLoading}
              onRetryParagraphs={onRetryParagraphs}
              isAuthor={isAuthor}
              readMode={readMode}
            />
          </div>
        ) : isEditingContent && isAuthor ? (
          /* ── Edit Content layout ── */
          <ParagraphEditor
            chapter={chapter}
            paragraphs={paragraphs}
            onSave={onSaveParagraphs}
            onCancel={onCancelContent}
            saving={savingParagraphs}
            onImageUpload={onImageUpload}
            onCoverUpload={onCoverUploadFile}
            onCoverDeleteFile={onCoverDeleteFile}
            onDeleteParagraph={onDeleteParagraph}
            onDirtyChange={(dirty) => {
              setContentDirty(dirty);
            }}
            onSaveReady={(handler) => { saveContentHandlerRef.current = handler; }}
            onCancelReady={(cancel) => { cancelAutosaveRef.current = cancel; }}
            onWordCountChange={setLiveWordCount}
            onRevertAllReady={(handler) => { revertAllHandlerRef.current = handler; }}
            onRevertingAllChange={setRevertingAll}
            onRestoreReady={(handler) => { restoreHandlerRef.current = handler; }}
          />
        ) : (
          /* ── Normal layout ── */
          <>
            {/* Chapter header — cover backdrop + Back-to-Book + title/summary */}
            <section className="relative overflow-hidden border-b border-zinc-200 dark:border-zinc-800 bg-gradient-to-b from-zinc-50 to-white dark:from-zinc-900 dark:to-zinc-950">
              {chapter.cover_url && showCover && (
                <div
                  aria-hidden
                  className="absolute inset-0 bg-cover bg-center transition-opacity"
                  style={{
                    backgroundImage: chapter.cover_url.startsWith("linear-gradient")
                      ? chapter.cover_url
                      : `url(${chapter.cover_url})`,
                    opacity: effectiveCoverOpacity / 100,
                  }}
                />
              )}
              {/* "Back to Book" */}
              <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-4">
                <a
                  href={buildBookPath(chapter.book_id)}
                  className="inline-flex items-center gap-1.5 text-sm text-zinc-500 hover:text-orange-600 dark:hover:text-orange-400 transition-colors"
                >
                  <ChevronLeft className="h-4 w-4" />
                  Back to book
                </a>
              </div>

              {/* Title + Summary + Meta + Cover controls (author edit) */}
              <div className="relative z-10 max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-14">
                <div className="flex items-center justify-center mb-3">
                  <Badge
                    variant="secondary"
                    className="bg-orange-100 dark:bg-orange-500/15 text-orange-700 dark:text-orange-400 border-0 font-medium"
                  >
                    <BookOpen className="h-3 w-3" />
                    Chapter {chapter.order}
                  </Badge>
                </div>

                {isEditingChapter ? (
                  <input
                    type="text"
                    value={editTitle}
                    onChange={(e) => onEditTitleChange(e.target.value)}
                    disabled={updatePending}
                    placeholder="Chapter title"
                    /* Plain <input> (not shadcn Input). */
                    className="text-balance text-3xl sm:text-4xl font-bold tracking-tight text-center text-zinc-950 dark:text-zinc-50 w-full bg-transparent border-0 border-b border-zinc-200 dark:border-zinc-800 rounded-none focus:outline-none focus:border-orange-400 px-0 py-2 transition-colors"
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

                {isEditingChapter ? (
                  <textarea
                    value={editSummary}
                    onChange={(e) => onEditSummaryChange(e.target.value)}
                    disabled={updatePending}
                    rows={1}
                    placeholder="A short summary of this chapter..."
                    /* Plain <textarea> (not shadcn Textarea). */
                    className="mt-4 text-base sm:text-lg text-zinc-600 dark:text-zinc-400 leading-relaxed text-center max-w-2xl mx-auto w-full bg-transparent border-0 border-b border-zinc-200 dark:border-zinc-800 rounded-none focus:outline-none focus:border-orange-400 px-0 py-1 field-sizing-content resize-none transition-colors"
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

                {/* Cover controls (author + edit mode only) */}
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

            {/* Body + nav wrapper — 3-column grid */}
            <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 py-10 sm:py-14 grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_minmax(0,42rem)_minmax(0,1fr)] gap-6 xl:gap-8">
              {/* Left sidebar */}
              <div className="lg:justify-self-end">
                {isAuthor ? (
                  <ChapterListSidebar
                    chapters={allChapters}
                    currentChapterId={chapter.id}
                    onCreateChapter={onCreateChapter}
                    createPending={createChapterPending}
                  />
                ) : (
                  <ChapterSidebar
                    authorName={book?.author_name}
                    authorUserId={book?.user_id}
                    authorPicture={book?.author_picture}
                    authorUsername={book?.author_username}
                  />
                )}
              </div>

              {/* Main content. */}
              <div className="w-full">
                <ReadingContainer
                  chapter={chapter}
                  paragraphs={paragraphs}
                  book={book}
                  next={next}
                  paragraphsError={paragraphsError}
                  paragraphsLoading={paragraphsLoading}
                  onRetryParagraphs={onRetryParagraphs}
                  isAuthor={isAuthor}
                  readMode={false}
                />
              </div>

              {/* Right sidebar — reader only */}
              <div className="lg:justify-self-start">
                {!isAuthor && (
                  <BookRecommendations
                    visible={recommendationsVisible}
                    onToggle={onRecommendationsToggle}
                  />
                )}
              </div>
            </div>
          </>
        )}

        {/* ── Chapter Comment Section ── */}
        {!readMode && !isEditingContent && (
          <ChapterCommentSection chapterId={chapter.id} />
        )}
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

      {/* ── Checkpoint panel (author + edit content only) ── */}
      {isAuthor && isEditingContent && (
        <CheckpointPanel
          chapterId={chapter.id}
          open={checkpointPanelOpen}
          onOpenChange={setCheckpointPanelOpen}
          onRestored={async (cp) => {
            await restoreHandlerRef.current?.(cp);
          }}
        />
      )}
    </>
  );
}
