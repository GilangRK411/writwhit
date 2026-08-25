"use client";

import { useState } from "react";
import Link from "next/link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { motion } from "framer-motion";
import { toast } from "sonner";
import {
  AlertCircle,
  ChevronUp,
  ChevronDown,
  Clock,
  FileText,
  Lock,
  Inbox,
  Layers,
  FileText as FileTextIcon,
  Pencil,
  Trash2,
  MoreVertical,
  FolderInput,
  Eye,
  EyeOff,
  Archive,
  ChevronRight,
  Loader2,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Separator } from "@/components/ui/separator";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  DropdownMenuSub,
  DropdownMenuSubTrigger,
  DropdownMenuSubContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";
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
import { listChaptersByBook, updateChapter, deleteChapter } from "@/lib/api/chapter";
import { listArcsByBook, deleteArc as deleteArcApi } from "@/lib/api/arcs";
import { ArcCreateDialog } from "@/components/book/arc-create-dialog";
import { MoveChapterDialog } from "@/components/book/move-chapter-dialog";
import {
  ApiError,
  type ArcResponse,
  type ChapterResponse,
  type ChapterStatus,
} from "@/types/api";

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
  isAuthor = false,
  onMoveChapter,
  onDeleteChapter,
  onSetChapterStatus,
  disabled = false,
}: {
  chapter: ChapterResponse;
  index: number;
  isAuthor?: boolean;
  onMoveChapter?: (chapter: ChapterResponse) => void;
  onDeleteChapter?: (chapter: ChapterResponse) => void;
  onSetChapterStatus?: (chapter: ChapterResponse, status: string) => void;
  disabled?: boolean;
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
      <div className="group flex items-center gap-3 sm:gap-4 p-3 sm:p-4 rounded-lg hover:bg-zinc-50 dark:hover:bg-zinc-900 transition-colors">
        {/* Order number — clickable, navigates to chapter */}
        <Link
          href={`/chapters/${chapter.id}`}
          className="shrink-0 flex flex-col items-center justify-center w-10 sm:w-12 h-10 sm:h-12 rounded-md bg-zinc-100 dark:bg-zinc-900 text-zinc-500 dark:text-zinc-400 group-hover:bg-orange-100 dark:group-hover:bg-orange-500/15 group-hover:text-orange-600 dark:group-hover:text-orange-400 transition-colors font-semibold text-xs sm:text-sm no-underline"
          aria-label={`Open ${chapter.title}`}
        >
          {String(chapter.order ?? index + 1).padStart(2, "0")}
        </Link>

        {/* Title + meta — clickable, navigates to chapter */}
        <Link
          href={`/chapters/${chapter.id}`}
          className="flex-1 min-w-0 flex flex-col gap-0.5 no-underline"
          aria-label={`Open ${chapter.title}`}
        >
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
        </Link>

        {/* Upvotes — NOT clickable (display only) */}
        <div className="shrink-0 flex flex-col items-center justify-center text-zinc-400 dark:text-zinc-500 group-hover:text-orange-600 dark:group-hover:text-orange-400 transition-colors min-w-[3rem] pointer-events-none">
          <ChevronUp className="h-4 w-4" />
          <span className="text-xs font-medium">
            {formatNumber(chapter.upvote_count)}
          </span>
        </div>

        {/* Author-only: chapter actions dropdown menu — clickable, does NOT navigate */}
        {isAuthor && (onMoveChapter || onDeleteChapter || onSetChapterStatus) && (
          <div className="shrink-0">
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  size="icon"
                  variant="ghost"
                  className="h-8 w-8 text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                  aria-label={`Chapter actions for ${chapter.title}`}
                  disabled={disabled}
                >
                  <MoreVertical className="h-4 w-4" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-52">
                {/* Move to arc */}
                {onMoveChapter && (
                  <DropdownMenuItem
                    onClick={() => onMoveChapter(chapter)}
                    className="cursor-pointer"
                  >
                    <FolderInput className="h-4 w-4" />
                    Move to arc...
                  </DropdownMenuItem>
                )}

                {/* Set Chapter Status — submenu with 3 options */}
                {onSetChapterStatus && (
                  <DropdownMenuSub>
                    <DropdownMenuSubTrigger className="cursor-pointer">
                      <Eye className="h-4 w-4" />
                      Set status
                    </DropdownMenuSubTrigger>
                    <DropdownMenuSubContent className="w-44">
                      <DropdownMenuRadioGroup
                        value={String(chapter.status ?? "draft")}
                        onValueChange={(status) => onSetChapterStatus(chapter, status)}
                      >
                        <DropdownMenuRadioItem value="published" className="cursor-pointer">
                          <Eye className="h-4 w-4 text-emerald-500" />
                          <span>Published</span>
                        </DropdownMenuRadioItem>
                        <DropdownMenuRadioItem value="draft" className="cursor-pointer">
                          <EyeOff className="h-4 w-4 text-zinc-500" />
                          <span>Draft</span>
                        </DropdownMenuRadioItem>
                        <DropdownMenuRadioItem value="archived" className="cursor-pointer">
                          <Archive className="h-4 w-4 text-rose-500" />
                          <span>Archived</span>
                        </DropdownMenuRadioItem>
                      </DropdownMenuRadioGroup>
                    </DropdownMenuSubContent>
                  </DropdownMenuSub>
                )}

                {/* Separator before destructive action */}
                {onDeleteChapter && <DropdownMenuSeparator />}

                {/* Delete Chapter — destructive */}
                {onDeleteChapter && (
                  <DropdownMenuItem
                    onClick={() => onDeleteChapter(chapter)}
                    className="cursor-pointer text-rose-600 dark:text-rose-400 focus:text-rose-700 dark:focus:text-rose-300 focus:bg-rose-50 dark:focus:bg-rose-500/10"
                  >
                    <Trash2 className="h-4 w-4" />
                    Delete chapter
                  </DropdownMenuItem>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        )}
      </div>
    </motion.div>
  );
}

function ChapterRowSkeleton() {
  return (
    <div className="flex items-center gap-3 sm:gap-4 p-3 sm:p-4 rounded-lg">
      <Skeleton className="shrink-0 w-10 sm:w-12 h-10 sm:h-12 rounded-md" />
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
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-1">
        {Array.from({ length: 5 }).map((_, i) => (
          <ChapterRowSkeleton key={i} />
        ))}
      </div>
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

/**
 * A collapsible arc group. Shows the arc header (colored dot + title +
 * description + chapter count badge + chevron + author-only edit/delete
 * buttons). When expanded, shows the chapters belonging to this arc.
 */
function ArcGroup({
  arc,
  chapters,
  defaultOpen = true,
  isAuthor = false,
  onEditArc,
  onDeleteArc,
  onMoveChapter,
  onDeleteChapter,
  onSetChapterStatus,
  disabled = false,
}: {
  arc: ArcResponse;
  chapters: ChapterResponse[];
  defaultOpen?: boolean;
  isAuthor?: boolean;
  onEditArc?: (arc: ArcResponse) => void;
  onDeleteArc?: (arc: ArcResponse) => void;
  onMoveChapter?: (chapter: ChapterResponse) => void;
  onDeleteChapter?: (chapter: ChapterResponse) => void;
  onSetChapterStatus?: (chapter: ChapterResponse, status: string) => void;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const arcColor = arc.color || "#ea580c";

  return (
    <Collapsible open={open} onOpenChange={setOpen} className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 overflow-hidden">
      {/* Arc header (clickable) */}
      <div className="flex items-center gap-2 p-3 hover:bg-zinc-50 dark:hover:bg-zinc-800/50 transition-colors">
        {/* Colored dot + collapsible trigger */}
        <CollapsibleTrigger asChild>
          <button
            type="button"
            className="flex flex-1 items-center gap-3 text-left min-w-0"
          >
            <span
              className="shrink-0 h-3 w-3 rounded-full ring-2 ring-zinc-100 dark:ring-zinc-800"
              style={{ backgroundColor: arcColor }}
              aria-hidden
            />
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="font-semibold text-zinc-900 dark:text-zinc-100 line-clamp-1">
                  {arc.title}
                </h3>
                <Badge variant="secondary" className="font-normal text-[10px] h-5">
                  {chapters.length} {chapters.length === 1 ? "chapter" : "chapters"}
                </Badge>
              </div>
              {arc.description && (
                <p className="text-sm text-zinc-500 dark:text-zinc-400 line-clamp-1 mt-0.5">
                  {arc.description}
                </p>
              )}
            </div>
            <div className="shrink-0 text-zinc-400 dark:text-zinc-500">
              {open ? (
                <ChevronDown className="h-5 w-5" />
              ) : (
                <ChevronUp className="h-5 w-5 rotate-90" />
              )}
            </div>
          </button>
        </CollapsibleTrigger>

        {/* Author-only edit/delete buttons */}
        {isAuthor && (
          <div className="flex items-center gap-1 shrink-0 pl-2 border-l border-zinc-100 dark:border-zinc-800">
            <Button
              size="icon"
              variant="ghost"
              className="h-7 w-7 text-zinc-500 hover:text-orange-600 dark:hover:text-orange-400 hover:bg-orange-50 dark:hover:bg-orange-500/10"
              onClick={() => onEditArc?.(arc)}
              disabled={disabled}
              aria-label={`Edit arc ${arc.title}`}
              title="Edit arc"
            >
              <Pencil className="h-3.5 w-3.5" />
            </Button>
            <Button
              size="icon"
              variant="ghost"
              className="h-7 w-7 text-zinc-500 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/10"
              onClick={() => onDeleteArc?.(arc)}
              disabled={disabled}
              aria-label={`Delete arc ${arc.title}`}
              title="Delete arc"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </Button>
          </div>
        )}
      </div>

      {/* Chapters inside this arc (collapsible content) */}
      <CollapsibleContent>
        <div className="border-t border-zinc-100 dark:border-zinc-800 bg-zinc-50/50 dark:bg-zinc-950/30">
          {chapters.length === 0 ? (
            <div className="p-6 text-center text-sm text-zinc-500 dark:text-zinc-400">
              No chapters in this arc yet.
            </div>
          ) : (
            <div className="flex flex-col">
              {chapters.map((chapter, i) => (
                <div key={chapter.id}>
                  <ChapterRow
                    chapter={chapter}
                    index={i}
                    isAuthor={isAuthor}
                    onMoveChapter={onMoveChapter}
                    onDeleteChapter={onDeleteChapter}
                    onSetChapterStatus={onSetChapterStatus}
                    disabled={disabled}
                  />
                  {i < chapters.length - 1 && (
                    <Separator className="bg-zinc-100 dark:bg-zinc-800/60" />
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </CollapsibleContent>
    </Collapsible>
  );
}

/**
 * Standalone chapters section — chapters without an arc_id. Rendered as a
 * flat list (no collapsible wrapper, since there's no arc to group by).
 */
function StandaloneChapters({
  chapters,
  isAuthor = false,
  onMoveChapter,
  onDeleteChapter,
  onSetChapterStatus,
  disabled = false,
}: {
  chapters: ChapterResponse[];
  isAuthor?: boolean;
  onMoveChapter?: (chapter: ChapterResponse) => void;
  onDeleteChapter?: (chapter: ChapterResponse) => void;
  onSetChapterStatus?: (chapter: ChapterResponse, status: string) => void;
  disabled?: boolean;
}) {
  return (
    <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 overflow-hidden">
      {/* Section header */}
      <div className="flex items-center gap-2 p-4 border-b border-zinc-100 dark:border-zinc-800">
        <FileTextIcon className="h-4 w-4 text-zinc-400 dark:text-zinc-500" />
        <h3 className="font-semibold text-zinc-900 dark:text-zinc-100">
          Standalone Chapters
        </h3>
        <Badge variant="secondary" className="font-normal text-[10px] h-5">
          {chapters.length} {chapters.length === 1 ? "chapter" : "chapters"}
        </Badge>
      </div>
      {/* Chapter rows */}
      <div className="flex flex-col">
        {chapters.map((chapter, i) => (
          <div key={chapter.id}>
            <ChapterRow
              chapter={chapter}
              index={i}
              isAuthor={isAuthor}
              onMoveChapter={onMoveChapter}
              onDeleteChapter={onDeleteChapter}
              onSetChapterStatus={onSetChapterStatus}
              disabled={disabled}
            />
            {i < chapters.length - 1 && (
              <Separator className="bg-zinc-100 dark:bg-zinc-800/60" />
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

export function ChapterList({
  bookId,
  isAuthor = false,
  disabled = false,
}: {
  bookId: string;
  isAuthor?: boolean;
  disabled?: boolean;
}) {
  const [editArc, setEditArc] = useState<ArcResponse | null>(null);
  const [deleteArc, setDeleteArc] = useState<ArcResponse | null>(null);
  const [arcDialogOpen, setArcDialogOpen] = useState(false);
  const [arcDeleteOpen, setArcDeleteOpen] = useState(false);
  const [moveChapterTarget, setMoveChapterTarget] = useState<ChapterResponse | null>(null);
  const [moveChapterDialogOpen, setMoveChapterDialogOpen] = useState(false);
  const [deleteChapterTarget, setDeleteChapterTarget] = useState<ChapterResponse | null>(null);
  const [chapterDeleteOpen, setChapterDeleteOpen] = useState(false);
  const [deletingChapter, setDeletingChapter] = useState(false);
  const [updatingStatus, setUpdatingStatus] = useState(false);
  const queryClient = useQueryClient();

  // Fetch chapters — TanStack Query dedupes with page.tsx's chapters query.
  const {
    data: chaptersData,
    isLoading,
    isError,
    error,
    refetch,
  } = useQuery({
    queryKey: ["chapters", bookId],
    queryFn: () => listChaptersByBook(bookId, 1, 100),
    retry: 1,
    throwOnError: false,
  });

  // Fetch arcs — TanStack Query dedupes with page.tsx's arcs query (same key).
  const { data: arcs } = useQuery({
    queryKey: ["arcs", bookId],
    queryFn: () => listArcsByBook(bookId),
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

  // Normalize + sort chapters by order.
  const rawChapters = Array.isArray(chaptersData?.items)
    ? chaptersData!.items
    : Array.isArray(chaptersData)
    ? chaptersData
    : [];
  const chapters = rawChapters
    .slice()
    .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));

  if (chapters.length === 0 && (arcs?.length ?? 0) === 0) return <EmptyState />;

  // Sort arcs by order.
  const sortedArcs = (arcs ?? []).slice().sort((a, b) => (a.order ?? 0) - (b.order ?? 0));

  // Group chapters by arc_id.
  // - arcChapters: Map<arc_id, ChapterResponse[]>
  // - standalone: chapters with arc_id === null/undefined/"" (no arc)
  const arcChapters = new Map<string, ChapterResponse[]>();
  const standalone: ChapterResponse[] = [];

  for (const chapter of chapters) {
    const arcId = chapter.arc_id;
    // Treat null, undefined, empty string, and literal "null" as standalone.
    if (!arcId || arcId === "null" || arcId === "") {
      standalone.push(chapter);
    } else {
      const existing = arcChapters.get(arcId);
      if (existing) {
        existing.push(chapter);
      } else {
        arcChapters.set(arcId, [chapter]);
      }
    }
  }

  // Arc edit/delete handlers (author only).
  const handleEditArc = (arc: ArcResponse) => {
    setEditArc(arc);
    setArcDialogOpen(true);
  };
  const handleDeleteArc = (arc: ArcResponse) => {
    setDeleteArc(arc);
    setArcDeleteOpen(true);
  };
  const confirmDeleteArc = async () => {
    if (!deleteArc) return;
    try {
      await deleteArcApi(deleteArc.id);
      toast.success("Arc deleted");
      await queryClient.invalidateQueries({ queryKey: ["arcs", bookId] });
      await queryClient.invalidateQueries({ queryKey: ["chapters", bookId] });
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Failed to delete arc");
    } finally {
      setArcDeleteOpen(false);
      setDeleteArc(null);
    }
  };

  // Chapter move handler (author only) — opens the MoveChapterDialog.
  const handleMoveChapter = (chapter: ChapterResponse) => {
    setMoveChapterTarget(chapter);
    setMoveChapterDialogOpen(true);
  };

  // Chapter delete handler (author only) — opens AlertDialog confirmation.
  const handleDeleteChapter = (chapter: ChapterResponse) => {
    setDeleteChapterTarget(chapter);
    setChapterDeleteOpen(true);
  };

  // Confirm chapter deletion — calls DELETE /chapters/:id.
  const confirmDeleteChapter = async () => {
    if (!deleteChapterTarget) return;
    setDeletingChapter(true);
    try {
      await deleteChapter(deleteChapterTarget.id);
      await queryClient.invalidateQueries({ queryKey: ["chapters", bookId] });
      await queryClient.invalidateQueries({ queryKey: ["arcs", bookId] });
      toast.success("Chapter deleted permanently");
    } catch (err) {
      const message =
        err instanceof ApiError
          ? err.code === 0
            ? "Backend not reachable. Make sure your Go backend is running."
            : err.message
          : "Failed to delete chapter.";
      toast.error(message);
    } finally {
      setDeletingChapter(false);
      setChapterDeleteOpen(false);
      setDeleteChapterTarget(null);
    }
  };

  // Set chapter status handler (author only) — calls PATCH /chapters/:id
  // with body { status: "draft" | "published" | "archived" }.
  const handleSetChapterStatus = async (chapter: ChapterResponse, status: string) => {
    // Skip if the status is already the same — no-op.
    if (String(chapter.status ?? "draft") === status) return;
    setUpdatingStatus(true);
    try {
      await updateChapter(chapter.id, { status });
      await queryClient.invalidateQueries({ queryKey: ["chapters", bookId] });
      toast.success(`Chapter status set to ${status}`);
    } catch (err) {
      const message =
        err instanceof ApiError
          ? err.code === 0
            ? "Backend not reachable. Make sure your Go backend is running."
            : err.message
          : "Failed to update chapter status.";
      toast.error(message);
    } finally {
      setUpdatingStatus(false);
    }
  };

  return (
    <>
      <div className="flex flex-col gap-3">
        {/* Arc groups — render all arcs (sorted by order) */}
        {sortedArcs.length > 0 && (
          <div className="flex flex-col gap-3">
            {sortedArcs.map((arc) => (
              <ArcGroup
                key={arc.id}
                arc={arc}
                chapters={arcChapters.get(arc.id) ?? []}
                defaultOpen={true}
                isAuthor={isAuthor}
                onEditArc={handleEditArc}
                onDeleteArc={handleDeleteArc}
                onMoveChapter={handleMoveChapter}
                onDeleteChapter={handleDeleteChapter}
                onSetChapterStatus={handleSetChapterStatus}
                disabled={disabled || updatingStatus}
              />
            ))}
          </div>
        )}

        {/* Standalone chapters (no arc) */}
        {standalone.length > 0 && (
          <div className="flex flex-col gap-2">
            {sortedArcs.length > 0 && (
              <div className="flex items-center gap-2 px-1">
                <FileTextIcon className="h-4 w-4 text-zinc-400 dark:text-zinc-500" />
                <h3 className="text-sm font-semibold text-zinc-700 dark:text-zinc-300 uppercase tracking-wider">
                  Without Arc
                </h3>
              </div>
            )}
            <StandaloneChapters
              chapters={standalone}
              isAuthor={isAuthor}
              onMoveChapter={handleMoveChapter}
              onDeleteChapter={handleDeleteChapter}
              onSetChapterStatus={handleSetChapterStatus}
              disabled={disabled || updatingStatus}
            />
          </div>
        )}
      </div>

      {/* Arc edit dialog — only render for authors */}
      {isAuthor && (
        <ArcCreateDialog
          bookId={bookId}
          arc={editArc ?? undefined}
          open={arcDialogOpen}
          onOpenChange={(open) => {
            setArcDialogOpen(open);
            if (!open) setEditArc(null);
          }}
        />
      )}

      {/* Move chapter dialog — only render for authors */}
      {isAuthor && (
        <MoveChapterDialog
          bookId={bookId}
          chapter={moveChapterTarget}
          open={moveChapterDialogOpen}
          onOpenChange={(open) => {
            setMoveChapterDialogOpen(open);
            if (!open) setMoveChapterTarget(null);
          }}
        />
      )}

      {/* Arc delete confirmation */}
      <AlertDialog open={arcDeleteOpen} onOpenChange={setArcDeleteOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete arc?</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently delete <strong>{deleteArc?.title}</strong>.
              Chapters inside this arc will become standalone (they won&apos;t be
              deleted).
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={confirmDeleteArc}
              className="bg-rose-600 hover:bg-rose-700 text-white"
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Chapter delete confirmation — warns permanent deletion */}
      <AlertDialog open={chapterDeleteOpen} onOpenChange={setChapterDeleteOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete chapter permanently?</AlertDialogTitle>
            <AlertDialogDescription>
              This action cannot be undone. The chapter{" "}
              <strong>&ldquo;{deleteChapterTarget?.title}&rdquo;</strong> and all
              its content (paragraphs, comments, upvotes) will be permanently
              removed from this book.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deletingChapter}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={confirmDeleteChapter}
              disabled={deletingChapter}
              className="bg-rose-600 hover:bg-rose-700 text-white"
            >
              {deletingChapter ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Deleting...
                </>
              ) : (
                "Delete permanently"
              )}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}