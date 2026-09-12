"use client";

import { useMemo, useState, useEffect, useRef, useCallback } from "react";
import { useParams, useSearchParams } from "next/navigation";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  getChapter,
  getChapterParagraphs,
  listChaptersByBook,
  createChapter,
  updateChapter,
  deleteChapter,
  uploadChapterCover,
  deleteChapterCover,
  getChapterUpvotes,
  hasUpvotedChapter,
  toggleChapterUpvote,
  createParagraphsBulk,
  updateParagraph,
  deleteParagraph,
  createParagraphMedia,
  updateParagraphMedia,
} from "@/lib/api/chapter";
import { createCheckpoint } from "@/lib/api/checkpoint";
import { getBook } from "@/lib/api/books";
import { buildBookPath, buildChapterPath } from "@/lib/router";
import { useAuthStore } from "@/stores/auth-store";
import { ApiError, type ChapterResponse, type ChapterStatus, type EditableBlock } from "@/types/api";
import { ChapterView } from "@/components/chapter/chapter-view";
import {
  readChapterEditDraft,
  patchChapterEditDraft,
  clearChapterEditDraft,
  markChapterExited,
  isChapterExited,
  unmarkChapterExited,
} from "@/lib/chapter-edit-storage";

const SIBLING_PAGE_SIZE = 200;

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

  // Fallback: order-based comparison.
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

export default function ChapterPage() {
  const params = useParams<{
    chapterId?: string;
    chapterid?: string;
  }>();
  const chapterId = params?.chapterId || params?.chapterid || "";
  const searchParams = useSearchParams();
  const editMode = searchParams.get("edit");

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

  // ── Sibling chapters query (for prev/next by order) ──
  const bookId = chapter?.book_id ?? "";
  const siblingsQuery = useQuery({
    queryKey: ["chapters", bookId],
    queryFn: () => listChaptersByBook(bookId, 1, SIBLING_PAGE_SIZE),
    enabled: Boolean(bookId) && Boolean(chapter),
    retry: 1,
    throwOnError: false,
  });

  // ── Book query (for author profile sidebar + is_completed check) ──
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

  // ── Author mode ──
  const currentUser = useAuthStore((s) => s.user);
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const isAuthor =
    isAuthenticated &&
    Boolean(currentUser?.id) &&
    Boolean(bookQuery.data?.user_id) &&
    currentUser!.id === bookQuery.data!.user_id;

  // ── Inline chapter edit (title / summary only) ──
  const [isEditingChapter, setIsEditingChapter] = useState(false);
  const [editTitle, setEditTitle] = useState("");
  const [editSummary, setEditSummary] = useState("");
  const queryClient = useQueryClient();

  const restoredRef = useRef<string | null>(null);
  useEffect(() => {
    if (!chapter?.id) return;
    if (restoredRef.current === chapter.id) return;
    restoredRef.current = chapter.id;
    if (isChapterExited(chapter.id)) return;
    const draft = readChapterEditDraft(chapter.id);
    if (!draft) return;
    if (draft.contentBlocks && draft.contentBlocks.length > 0) {
      setIsEditingContent(true);
    } else if (draft.editTitle != null || draft.editSummary != null) {
      setIsEditingChapter(true);
      setEditTitle(draft.editTitle ?? chapter.title ?? "");
      setEditSummary(draft.editSummary ?? chapter.summary ?? "");
    }
  }, [chapter?.id, chapter?.title, chapter?.summary]);

  useEffect(() => {
    if (!chapter?.id) return;
    if (!isEditingChapter) return;
    patchChapterEditDraft(chapter.id, {
      editTitle,
      editSummary,
    });
  }, [chapter?.id, isEditingChapter, editTitle, editSummary]);

  const manualToggleRef = useRef(false);
  const handleToggleEditChapter = useCallback(() => {
    manualToggleRef.current = true;
    if (chapter?.id) unmarkChapterExited(chapter.id);
    setIsEditingChapter((v) => !v);
  }, [chapter?.id]);
  useEffect(() => {
    if (!isEditingChapter) return;
    if (!manualToggleRef.current) return;
    if (!chapter) return;
    setEditTitle(chapter.title ?? "");
    setEditSummary(chapter.summary ?? "");
    manualToggleRef.current = false;
  }, [isEditingChapter, chapter]);

  // ── Cover backdrop opacity (localStorage-backed, all users) ──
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
        if (typeof parsed.opacity === "number") setCoverOpacity(parsed.opacity);
        if (typeof parsed.show === "boolean") setShowCover(parsed.show);
      }
    } catch {
    }
  }, [chapter?.id]);

  useEffect(() => {
    if (!chapter?.id) return;
    try {
      localStorage.setItem(
        COVER_LS_KEY,
        JSON.stringify({ opacity: coverOpacity, show: showCover })
      );
    } catch {
    }
  }, [coverOpacity, showCover, chapter?.id]);

  // ── Mutation: save chapter edits (PATCH /chapters/:id) ──
  const updateMutation = useMutation({
    mutationFn: (payload: {
      title?: string;
      summary?: string | null;
    }) => updateChapter(chapter!.id, payload),
    onSuccess: () => {
      clearChapterEditDraft(chapter!.id);
      unmarkChapterExited(chapter!.id);
      queryClient.invalidateQueries({ queryKey: ["chapter", chapter!.id] });
      queryClient.invalidateQueries({ queryKey: ["chapters", chapter!.book_id] });
      toast.success("Chapter updated");
      window.location.reload();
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
    const payload: { title?: string; summary?: string | null } = {};
    if (editTitle !== (chapter.title ?? "")) payload.title = editTitle;
    if (editSummary !== (chapter.summary ?? "")) payload.summary = editSummary || null;
    if (Object.keys(payload).length === 0) {
      toast.info("No changes to save");
      markChapterExited(chapter.id);
      setIsEditingChapter(false);
      return;
    }
    updateMutation.mutate(payload);
  }

  const isDirty =
    editTitle !== (chapter?.title ?? "") ||
    editSummary !== (chapter?.summary ?? "");

  // ── Mutation: change chapter status ──
  const statusMutation = useMutation({
    mutationFn: (status: ChapterStatus | string) =>
      updateChapter(chapter!.id, { status }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["chapter", chapter!.id] });
      queryClient.invalidateQueries({ queryKey: ["chapters", chapter!.book_id] });
      toast.success("Chapter status updated");
    },
    onError: (err) => {
      const message =
        err instanceof ApiError
          ? err.code === 0
            ? "Server not reachable, try again later."
            : err.message
          : "Failed to update chapter status.";
      toast.error(message);
    },
  });

  // ── Delete chapter ──
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const deleteMutation = useMutation({
    mutationFn: () => deleteChapter(chapter!.id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["chapters", chapter!.book_id] });
      toast.success("Chapter deleted");
      window.location.href = buildBookPath(chapter!.book_id);
    },
    onError: (err) => {
      const message =
        err instanceof ApiError
          ? err.code === 0
            ? "Server not reachable, try again later."
            : err.message
          : "Failed to delete chapter.";
      toast.error(message);
    },
  });

  // ── Cover upload / delete ──
  const coverFileInputRef = useRef<HTMLInputElement>(null);

  const coverUploadMutation = useMutation({
    mutationFn: (file: File) => uploadChapterCover(chapter!.id, file),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["chapter", chapter!.id] });
      toast.success("Chapter cover updated");
    },
    onError: (err) => {
      const message =
        err instanceof Error
          ? err.message
          : "Failed to upload cover.";
      toast.error(message);
    },
  });

  const coverDeleteMutation = useMutation({
    mutationFn: () => deleteChapterCover(chapter!.id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["chapter", chapter!.id] });
      setShowCover(false);
      toast.success("Chapter cover removed");
    },
    onError: (err) => {
      const message =
        err instanceof ApiError
          ? err.code === 0
            ? "Server not reachable, try again later."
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

  // ── Chapter upvote (available to all authenticated users) ──
  const upvoteCountQuery = useQuery({
    queryKey: ["chapter-upvotes", chapterId],
    queryFn: () => getChapterUpvotes(chapterId),
    enabled: Boolean(chapterId),
    retry: 1,
    throwOnError: false,
  });

  const upvoteStatusQuery = useQuery({
    queryKey: ["chapter-upvoted", chapterId],
    queryFn: () => hasUpvotedChapter(chapterId),
    enabled: Boolean(chapterId) && isAuthenticated,
    retry: 1,
    throwOnError: false,
  });

  const upvoteMutation = useMutation({
    mutationFn: () => toggleChapterUpvote(chapter!.id),
    onMutate: async () => {
      await queryClient.cancelQueries({
        queryKey: ["chapter-upvoted", chapterId],
      });
      const prevStatus = queryClient.getQueryData([
        "chapter-upvoted",
        chapterId,
      ]);
      queryClient.setQueryData(["chapter-upvoted", chapterId], (old: unknown) => {
        if (old && typeof old === "object" && "upvoted" in old) {
          return { ...(old as object), upvoted: !(old as { upvoted: boolean }).upvoted };
        }
        return old;
      });
      return { prevStatus };
    },
    onError: (_err, _vars, ctx) => {

      if (ctx?.prevStatus) {
        queryClient.setQueryData(
          ["chapter-upvoted", chapterId],
          ctx.prevStatus
        );
      }
      toast.error("Failed to toggle upvote.");
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ["chapter-upvoted", chapterId] });
      queryClient.invalidateQueries({ queryKey: ["chapter-upvotes", chapterId] });
    },
  });

  // ── Recommendations sidebar visibility ──
  const [recommendationsVisible, setRecommendationsVisible] = useState(true);

  // ── Edit Content (paragraph editor) ──
  const [isEditingContent, setIsEditingContent] = useState(false);
  const contentRestoredRef = useRef<string | null>(null);
  useEffect(() => {
    if (!chapter?.id) return;
    if (contentRestoredRef.current === chapter.id) return;
    contentRestoredRef.current = chapter.id;
    if (isChapterExited(chapter.id)) return;
    const draft = readChapterEditDraft(chapter.id);
    if (draft?.contentBlocks && draft.contentBlocks.length > 0) {
      setIsEditingContent(true);
    }
  }, [chapter?.id]);

  const editModeTriggeredRef = useRef<string | null>(null);
  useEffect(() => {
    if (!chapter?.id) return;
    if (editModeTriggeredRef.current === chapter.id) return;
    if (editMode !== "content") return;
    editModeTriggeredRef.current = chapter.id;
    setIsEditingChapter(true);
    setIsEditingContent(true);
  }, [chapter?.id, editMode]);

  // ── Save paragraphs mutation ──
  const saveParagraphsMutation = useMutation({
    mutationFn: async (data: {
      title: string;
      summary: string;
      blocks: EditableBlock[];
    }) => {
      // 1. Update chapter title + summary
      await updateChapter(chapter!.id, {
        title: data.title,
        summary: data.summary || null,
      });

      // 2. Collect new blocks → bulk create
      const newBlocks = data.blocks.filter(
        (b) =>
          b.isNew &&
          !b.isDeleted &&
          b.content.trim() &&
          !b.content.startsWith("data:")
      );
      if (newBlocks.length > 0) {
        await createParagraphsBulk(
          chapter!.id,
          newBlocks.map((b) => ({
            type: b.type,
            content: b.content,
            order: b.order,
          }))
        );
      }

      // 3. Update modified existing blocks (not new, not deleted)
      const dirtyBlocks = data.blocks.filter(
        (b) =>
          b.isDirty &&
          !b.isNew &&
          b.id &&
          !b.isDeleted &&
          !b.content.startsWith("data:")
      );
      for (const block of dirtyBlocks) {
        await updateParagraph(block.id!, {
          content: block.content,
          type: block.type,
          order: block.order,
        });
      }

      await createCheckpoint(chapter!.id, { label: "manual" });
    },
    onSuccess: () => {
      clearChapterEditDraft(chapter!.id);
      unmarkChapterExited(chapter!.id);
      queryClient.invalidateQueries({
        queryKey: ["chapter-paragraphs", chapterId],
      });
      queryClient.invalidateQueries({ queryKey: ["chapter", chapterId] });
      queryClient.invalidateQueries({ queryKey: ["chapters", chapter!.book_id] });
      toast.success("Content published");
      window.location.replace(buildChapterPath(chapterId));
    },
    onError: (err) => {
      const message =
        err instanceof ApiError
          ? err.code === 0
            ? "Backend not reachable."
            : err.message
          : err instanceof Error
          ? err.message
          : "Failed to save content.";
      toast.error(message);
    },
  });

  // ── Content dirty tracking + save handler ──
  const handleSaveContent = useCallback(() => {
  }, []);

  const handleCancelContent = useCallback(() => {
    if (chapter?.id) markChapterExited(chapter.id);
    setIsEditingContent(false);
    setIsEditingChapter(false);
  }, [chapter?.id]);

  // ── Image upload handler ──
  const handleImageUpload = useCallback(
    async (
      chapterId: string,
      file: File,
      order: number,
      existingParagraphId?: string
    ): Promise<string> => {
      if (existingParagraphId) {
        const res = await updateParagraphMedia(existingParagraphId, file);
        return res.content;
      }
      const res = await createParagraphMedia(chapterId, file, order);
      return res.content;
    },
    []
  );

  // ── Create chapter from sidebar (author) ──
  const createChapterMutation = useMutation({
    mutationFn: (params: {
      title: string;
      order: number;
      arc_id?: string | null;
    }) =>
      createChapter(chapter!.book_id, {
        title: params.title,
        order: params.order,
        arc_id: params.arc_id ?? undefined,
      }),
    onSuccess: (data) => {
      queryClient.invalidateQueries({
        queryKey: ["chapters", chapter!.book_id],
      });
      toast.success("Chapter created", {
        description: "Saved as a draft.",
      });
      window.location.href = buildChapterPath(data.id);
    },
    onError: (err) => {
      const message =
        err instanceof ApiError
          ? err.code === 0
            ? "Server not reachable, try again later."
            : err.message
          : "Failed to create chapter.";
      toast.error(message);
    },
  });

  function handleCreateChapterFromSidebar(title: string) {
    if (!chapter || !siblingsQuery.data) return;
    const allChapters = siblingsQuery.data.items;
    const sorted = allChapters
      .slice()
      .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
    const lastChapter = sorted[sorted.length - 1];
    const nextOrder = lastChapter
      ? (lastChapter.order ?? 0) + 1
      : 1;
    const arcId = lastChapter?.arc_id ?? null;
    createChapterMutation.mutate({
      title: title.trim(),
      order: nextOrder,
      arc_id: arcId,
    });
  }

  // ── Early returns: loading + error states ──
  if (!chapterId) {
    return null;
  }

  // Loading: chapter info or paragraphs still fetching AND no error.
  const isLoading =
    (chapterQuery.isLoading || paragraphsQuery.isLoading) &&
    !chapterQuery.isError;

  // Chapter error (404 / backend down).
  const chapterError = chapterQuery.isError
    ? (() => {
        const err = chapterQuery.error;
        const apiError = err instanceof ApiError ? err : null;
        const notFound =
          (apiError && (apiError.code === 404 || apiError.status === 404)) ||
          false;
        const backendDown = (apiError && apiError.code === 0) || false;
        return {
          title: notFound
            ? "Chapter not found"
            : backendDown
            ? "Server not reachable"
            : "Couldn't load chapter",
          message: notFound
            ? "The chapter you're looking for doesn't exist or has been removed."
            : backendDown
            ? "Server not reachable, try again later."
            : apiError?.message || "An unexpected error occurred.",
        };
      })()
    : null;

  return (
    <ChapterView
      // Data
      chapter={chapter}
      paragraphs={paragraphs}
      book={bookQuery.data}
      prev={prev}
      next={next}
      allChapters={siblingsQuery.data?.items ?? []}
      // Query states
      isLoading={isLoading}
      chapterError={chapterError}
      paragraphsError={paragraphsQuery.isError}
      paragraphsLoading={paragraphsQuery.isLoading}
      onRetryParagraphs={() => paragraphsQuery.refetch()}
      // Author mode
      isAuthor={isAuthor}
      // Upvote
      upvoted={upvoteStatusQuery.data?.upvoted ?? false}
      upvoteCount={upvoteCountQuery.data?.count}
      onUpvote={() => upvoteMutation.mutate()}
      upvoting={upvoteMutation.isPending}
      isAuthenticated={isAuthenticated}
      // Inline edit
      isEditingChapter={isEditingChapter}
      editTitle={editTitle}
      editSummary={editSummary}
      isDirty={isDirty}
      onEditTitleChange={setEditTitle}
      onEditSummaryChange={setEditSummary}
      onToggleEdit={handleToggleEditChapter}
      onSaveChapter={handleSaveChapter}
      onCancelEdit={() => {
        if (chapter?.id) markChapterExited(chapter.id);
        setIsEditingChapter(false);
      }}
      // Status + delete
      onStatusChange={(s) => statusMutation.mutate(s)}
      onDelete={() => setDeleteDialogOpen(true)}
      deleteDialogOpen={deleteDialogOpen}
      onDeleteConfirm={() => deleteMutation.mutate()}
      onDeleteDialogChange={setDeleteDialogOpen}
      deletePending={deleteMutation.isPending}
      authorMutating={authorMutating}
      // Cover opacity (all users)
      coverOpacity={coverOpacity}
      showCover={showCover}
      onCoverOpacityChange={setCoverOpacity}
      onToggleCover={() => setShowCover((v) => !v)}
      // Cover upload/delete (author)
      coverFileInputRef={coverFileInputRef}
      onCoverSelect={handleCoverSelect}
      onCoverUpload={() => coverFileInputRef.current?.click()}
      coverUploadPending={coverUploadMutation.isPending}
      onCoverDelete={() => coverDeleteMutation.mutate()}
      coverDeletePending={coverDeleteMutation.isPending}
      // Recommendations sidebar
      recommendationsVisible={recommendationsVisible}
      onRecommendationsToggle={setRecommendationsVisible}
      // Mutation states for inline edit form disabling
      updatePending={updateMutation.isPending}
      // Create chapter from sidebar (author)
      onCreateChapter={handleCreateChapterFromSidebar}
      createChapterPending={createChapterMutation.isPending}
      // Edit content (paragraph editor)
      isEditingContent={isEditingContent}
      onToggleEditContent={() => {
        if (chapter?.id) unmarkChapterExited(chapter.id);
        setIsEditingContent((v) => !v);
      }}
      onSaveParagraphs={async (data) => {
        await saveParagraphsMutation.mutateAsync(data);
      }}
      onCancelContent={handleCancelContent}
      onExitContent={handleCancelContent}
      onSaveContent={handleSaveContent}
      savingParagraphs={saveParagraphsMutation.isPending}
      onImageUpload={handleImageUpload}
      onCoverUploadFile={(file) => coverUploadMutation.mutateAsync(file)}
      onCoverDeleteFile={() => coverDeleteMutation.mutateAsync()}
      onDeleteParagraph={async (id) => { await deleteParagraph(id); }}
    />
  );
}
