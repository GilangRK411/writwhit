"use client";

import { useMemo, useState, useEffect, useRef } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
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
import { toast } from "sonner";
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
import { BookRecommendations } from "@/components/chapter/book-recommendations";
import { ChapterAuthorBar } from "@/components/chapter/chapter-bar";
import {
  getChapter,
  getChapterParagraphs,
  listChaptersByBook,
  updateChapter,
  deleteChapter,
  uploadChapterCover,
  deleteChapterCover,
} from "@/lib/api/chapter";
import { getBook } from "@/lib/api/books";
import { ROUTES, buildBookPath, buildChapterPath } from "@/lib/router";
import { useAuthStore } from "@/stores/auth-store";
import { ApiError, type ChapterResponse, type ChapterStatus } from "@/types/api";

interface ChapterViewProps {
  chapterId: string;
}

const SIBLING_PAGE_SIZE = 200;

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
          <p className="text-zinc-600 dark:text-zinc-400 max-w-md">
            {message}
          </p>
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

/**
 * Resolves adjacent chapters based on their `order`.
 * No status filtering is applied because the backend already controls
 * which chapters are visible to the current user.
 */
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
    const order = c.order ?? 0;

    if (order < currentOrder && (!prev || (prev.order ?? 0) < order)) {
      prev = c;
    }

    if (order > currentOrder && (!next || (next.order ?? 0) > order)) {
      next = c;
    }
  }

  return { prev, next };
}

export function ChapterView({ chapterId }: ChapterViewProps) {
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

  const currentUser = useAuthStore((s) => s.user);
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);

  const isAuthor =
    isAuthenticated &&
    Boolean(currentUser?.id) &&
    Boolean(bookQuery.data?.user_id) &&
    currentUser!.id === bookQuery.data!.user_id;

  const [isEditingChapter, setIsEditingChapter] = useState(false);
  const [editTitle, setEditTitle] = useState("");
  const [editSummary, setEditSummary] = useState("");
  const queryClient = useQueryClient();

  useEffect(() => {
    if (isEditingChapter && chapter) {
      setEditTitle(chapter.title ?? "");
      setEditSummary(chapter.summary ?? "");
    }
  }, [isEditingChapter, chapter]);

  const COVER_LS_KEY = `chapter-cover-${chapter?.id ?? ""}`;
  const [coverOpacity, setCoverOpacity] = useState<number>(15);
  const [showCover, setShowCover] = useState<boolean>(true);

  useEffect(() => {
    if (!chapter?.id) return;

    try {
      const raw = localStorage.getItem(COVER_LS_KEY);

      if (raw) {
        const parsed = JSON.parse(raw) as {
          opacity?: number;
          show?: boolean;
        };

        if (typeof parsed.opacity === "number") {
          setCoverOpacity(parsed.opacity);
        }

        if (typeof parsed.show === "boolean") {
          setShowCover(parsed.show);
        }
      }
    } catch {
      // Ignore malformed localStorage values.
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chapter?.id]);

  useEffect(() => {
    if (!chapter?.id) return;

    try {
      localStorage.setItem(
        COVER_LS_KEY,
        JSON.stringify({
          opacity: coverOpacity,
          show: showCover,
        })
      );
    } catch {
      // localStorage is non-critical.
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [coverOpacity, showCover, chapter?.id]);

  const updateMutation = useMutation({
    mutationFn: (payload: {
      title?: string;
      summary?: string | null;
    }) => updateChapter(chapter!.id, payload),
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: ["chapter", chapter!.id],
      });
      queryClient.invalidateQueries({
        queryKey: ["chapters", chapter!.book_id],
      });
      toast.success("Chapter updated");
      setIsEditingChapter(false);
    },
    onError: (err) => {
      const message =
        err instanceof ApiError
          ? err.code === 0
            ? "Backend not reachable. Make sure your Go backend is running."
            : err.message
          : "Failed to update chapter.";

      toast.error(message);
    },
  });

  function handleSaveChapter() {
    if (!chapter) return;

    const payload: {
      title?: string;
      summary?: string | null;
    } = {};

    if (editTitle !== (chapter.title ?? "")) {
      payload.title = editTitle;
    }

    if (editSummary !== (chapter.summary ?? "")) {
      payload.summary = editSummary || null;
    }

    if (Object.keys(payload).length === 0) {
      toast.info("No changes to save");
      setIsEditingChapter(false);
      return;
    }

    updateMutation.mutate(payload);
  }

  const isDirty =
    editTitle !== (chapter?.title ?? "") ||
    editSummary !== (chapter?.summary ?? "");

  const statusMutation = useMutation({
    mutationFn: (status: ChapterStatus | string) =>
      updateChapter(chapter!.id, { status }),
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: ["chapter", chapter!.id],
      });
      queryClient.invalidateQueries({
        queryKey: ["chapters", chapter!.book_id],
      });
      toast.success("Chapter status updated");
    },
    onError: (err) => {
      const message =
        err instanceof ApiError
          ? err.code === 0
            ? "Backend not reachable. Make sure your Go backend is running."
            : err.message
          : "Failed to update chapter status.";

      toast.error(message);
    },
  });

  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);

  const deleteMutation = useMutation({
    mutationFn: () => deleteChapter(chapter!.id),
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: ["chapters", chapter!.book_id],
      });
      toast.success("Chapter deleted");
      window.location.href = buildBookPath(chapter!.book_id);
    },
    onError: (err) => {
      const message =
        err instanceof ApiError
          ? err.code === 0
            ? "Backend not reachable. Make sure your Go backend is running."
            : err.message
          : "Failed to delete chapter.";

      toast.error(message);
    },
  });

  const coverFileInputRef = useRef<HTMLInputElement>(null);

  const coverUploadMutation = useMutation({
    mutationFn: (file: File) => uploadChapterCover(chapter!.id, file),
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: ["chapter", chapter!.id],
      });
      toast.success("Chapter cover updated");
    },
    onError: (err) => {
      const message =
        err instanceof Error ? err.message : "Failed to upload cover.";

      toast.error(message);
    },
  });

  const coverDeleteMutation = useMutation({
    mutationFn: () => deleteChapterCover(chapter!.id),
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: ["chapter", chapter!.id],
      });
      setShowCover(false);
      toast.success("Chapter cover removed");
    },
    onError: (err) => {
      const message =
        err instanceof ApiError
          ? err.code === 0
            ? "Backend not reachable. Make sure your Go backend is running."
            : err.message
          : "Failed to remove cover.";

      toast.error(message);
    },
  });

  function handleCoverSelect(file: File) {
    if (!chapter) return;
    coverUploadMutation.mutate(file);
  }

  const authorMutating =
    updateMutation.isPending ||
    statusMutation.isPending ||
    deleteMutation.isPending ||
    coverUploadMutation.isPending ||
    coverDeleteMutation.isPending;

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

  if (chapterQuery.isError || !chapter) {
    const err = chapterQuery.error;
    const apiError = err instanceof ApiError ? err : null;

    const notFound =
      (apiError && (apiError.code === 404 || apiError.status === 404)) ||
      false;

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

      <ChapterAuthorBar
        isAuthor={isAuthor}
        status={chapter.status}
        isEditing={isEditingChapter}
        isDirty={isDirty}
        mutating={authorMutating}
        hasCover={Boolean(chapter.cover_url)}
        coverOpacity={coverOpacity}
        showCover={showCover}
        onCoverOpacityChange={setCoverOpacity}
        onToggleCover={() => setShowCover((v) => !v)}
        onToggleEdit={() => setIsEditingChapter((v) => !v)}
        onSaveChapter={handleSaveChapter}
        onCancelEdit={() => setIsEditingChapter(false)}
        onStatusChange={(s) => statusMutation.mutate(s)}
        onDelete={() => setDeleteDialogOpen(true)}
      />

      <main className="flex-1 bg-white dark:bg-zinc-950">
        <section className="relative overflow-hidden border-b border-zinc-200 dark:border-zinc-800 bg-gradient-to-b from-zinc-50 to-white dark:from-zinc-900 dark:to-zinc-950">
          {chapter.cover_url && showCover && (
            <div
              aria-hidden
              className="absolute inset-0 bg-cover bg-center transition-opacity"
              style={{
                backgroundImage: chapter.cover_url.startsWith(
                  "linear-gradient"
                )
                  ? chapter.cover_url
                  : `url(${chapter.cover_url})`,
                opacity: coverOpacity / 100,
              }}
            />
          )}

          <div className="relative z-10 max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-14">
            <div className="mb-6">
              <a
                href={buildBookPath(chapter.book_id)}
                className="inline-flex items-center gap-1.5 text-sm text-zinc-500 hover:text-orange-600 dark:hover:text-orange-400 transition-colors"
              >
                <ChevronLeft className="h-4 w-4" />
                Back to book
              </a>
            </div>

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
              <Input
                value={editTitle}
                onChange={(e) => setEditTitle(e.target.value)}
                disabled={updateMutation.isPending}
                className="text-3xl sm:text-4xl font-bold tracking-tight h-auto py-2 text-center"
                placeholder="Chapter title"
              />
            ) : (
              <motion.h1
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{
                  duration: 0.4,
                  ease: [0.22, 1, 0.36, 1],
                }}
                className="text-balance text-3xl sm:text-4xl font-bold tracking-tight text-center text-zinc-950 dark:text-zinc-50"
              >
                {chapter.title}
              </motion.h1>
            )}

            {isEditingChapter ? (
              <Textarea
                value={editSummary}
                onChange={(e) => setEditSummary(e.target.value)}
                disabled={updateMutation.isPending}
                rows={3}
                className="resize-none mt-4 text-base sm:text-lg text-center max-w-2xl mx-auto"
                placeholder="A short summary of this chapter..."
              />
            ) : (
              chapter.summary && (
                <motion.p
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{
                    duration: 0.4,
                    delay: 0.1,
                    ease: [0.22, 1, 0.36, 1],
                  }}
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

            {isAuthor && isEditingChapter && (
              <div className="mt-6 flex flex-col gap-2 max-w-md mx-auto">
                <div className="flex items-center justify-between gap-2">
                  {chapter.cover_url ? (
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-8 px-3 text-xs border-rose-200 dark:border-rose-900/50 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/10 hover:border-rose-300 dark:hover:border-rose-700 gap-1.5"
                      onClick={() => coverDeleteMutation.mutate()}
                      disabled={coverDeleteMutation.isPending}
                      title="Remove cover"
                    >
                      {coverDeleteMutation.isPending ? (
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
                    onClick={() => coverFileInputRef.current?.click()}
                    disabled={coverUploadMutation.isPending}
                    title={chapter.cover_url ? "Replace cover" : "Add cover"}
                  >
                    {coverUploadMutation.isPending ? (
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

                      if (file) handleCoverSelect(file);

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

        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-10 sm:py-14 flex flex-col lg:flex-row gap-10 xl:gap-14">
          <ChapterSidebar
            authorName={bookQuery.data?.author_name}
            authorUsername={bookQuery.data?.author_username}
          />

          <div className="flex-1 min-w-0 max-w-3xl w-full mx-auto flex flex-col gap-10">
            <section className="w-full">
              <div className="flex items-center justify-center mb-8">
                <span className="h-px w-16 bg-zinc-200 dark:bg-zinc-800" />
                <span className="mx-3 text-zinc-300 dark:text-zinc-600">
                  ❦
                </span>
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

          <BookRecommendations
            visible={recommendationsVisible}
            onToggle={setRecommendationsVisible}
          />
        </div>
      </main>

      <AlertDialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              Delete chapter permanently?
            </AlertDialogTitle>

            <AlertDialogDescription>
              This action cannot be undone. The chapter{" "}
              <strong>&ldquo;{chapter.title}&rdquo;</strong> and all its
              content (paragraphs) will be permanently removed from this book.
            </AlertDialogDescription>
          </AlertDialogHeader>

          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleteMutation.isPending}>
              Cancel
            </AlertDialogCancel>

            <AlertDialogAction
              onClick={() => deleteMutation.mutate()}
              disabled={deleteMutation.isPending}
              className="bg-rose-600 hover:bg-rose-700 text-white"
            >
              {deleteMutation.isPending ? (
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
