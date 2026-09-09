"use client";

import { useState, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { motion } from "framer-motion";
import {
  Loader2,
  AlertCircle,
  History,
  RotateCcw,
  Inbox,
} from "lucide-react";
import { toast } from "sonner";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
} from "@/components/ui/sheet";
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
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import {
  listChapterCheckpoints,
  restoreCheckpoint,
  QK_CHECKPOINTS,
  QK_CHECKPOINT_LATEST,
} from "@/lib/api/checkpoint";
import {
  ApiError,
  type ChapterCheckpointResponse,
} from "@/types/api";

// ─── Constants ──────────────────────────────────────────────────────────
const PAGE_SIZE = 15;

const FILTERS = [
  { value: "all", label: "All" },
  { value: "auto", label: "Auto" },
  { value: "manual", label: "Manual" },
  { value: "restore", label: "Restore" },
] as const;

type FilterValue = (typeof FILTERS)[number]["value"];

const LABEL_STYLES: Record<string, string> = {
  auto: "bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300",
  manual:
    "bg-orange-100 text-orange-700 dark:bg-orange-500/15 dark:text-orange-400",
  restore:
    "bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-400",
};

// ─── Helpers ────────────────────────────────────────────────────────────
function formatRelativeTime(iso?: string) {
  if (!iso) return "";
  try {
    const date = new Date(iso);
    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffMins = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMins / 60);
    const diffDays = Math.floor(diffHours / 24);
    if (diffMins < 1) return "just now";
    if (diffMins < 60) return `${diffMins}m ago`;
    if (diffHours < 24) return `${diffHours}h ago`;
    if (diffDays < 7) return `${diffDays}d ago`;
    return date.toLocaleDateString(undefined, {
      year: "numeric",
      month: "short",
      day: "numeric",
    });
  } catch {
    return "";
  }
}

// ─── Main Panel ─────────────────────────────────────────────────────────
interface CheckpointPanelProps {
  chapterId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onRestored?: (checkpoint: ChapterCheckpointResponse) => void | Promise<void>;
}

export function CheckpointPanel({
  chapterId,
  open,
  onOpenChange,
  onRestored,
}: CheckpointPanelProps) {
  const queryClient = useQueryClient();
  const [filter, setFilter] = useState<FilterValue>("all");
  const [extraItems, setExtraItems] = useState<ChapterCheckpointResponse[]>([]);
  const [nextPageToLoad, setNextPageToLoad] = useState(2);
  const [loadingMore, setLoadingMore] = useState(false);
  const [restoreTarget, setRestoreTarget] =
    useState<ChapterCheckpointResponse | null>(null);
  const [restoring, setRestoring] = useState(false);

  // ── Query: fetch page 1 ──
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: [...QK_CHECKPOINTS(chapterId), filter, "list"],
    queryFn: () =>
      listChapterCheckpoints(chapterId, {
        page: 1,
        pageSize: PAGE_SIZE,
        label: filter === "all" ? undefined : filter,
      }),
    enabled: open && Boolean(chapterId),
    retry: 1,
    throwOnError: false,
  });

  // ── Reset extra items when filter changes (new query = fresh pagination) ──
  useEffect(() => {
    setExtraItems([]);
    setNextPageToLoad(2);
  }, [filter, chapterId]);

  // Combine page 1 (from query) + extra pages (from load-more)
  const firstPageItems = data?.items ?? [];
  const allItems = [...firstPageItems, ...extraItems];
  const totalCount = data?.total ?? 0;
  const hasMore = allItems.length < totalCount;

  // ── Restore mutation ──
  const restoreMutation = useMutation({
    mutationFn: (checkpointId: string) =>
      restoreCheckpoint(chapterId, checkpointId),
    onMutate: () => setRestoring(true),
    onSuccess: async (restoredCheckpoint) => {
      await queryClient.invalidateQueries({
        queryKey: QK_CHECKPOINTS(chapterId),
      });
      await queryClient.invalidateQueries({
        queryKey: QK_CHECKPOINT_LATEST(chapterId),
      });
      await queryClient.invalidateQueries({
        queryKey: ["chapter", chapterId],
      });
      await queryClient.invalidateQueries({
        queryKey: ["paragraphs", chapterId],
      });
      toast.success("Restored to checkpoint");
      try {
        await onRestored?.(restoredCheckpoint);
      } catch (e) {
        console.warn("[restore] editor reload failed", e);
      }
      setRestoreTarget(null);
      onOpenChange(false);
    },
    onError: (err) => {
      const message =
        err instanceof ApiError
          ? err.code === 0
            ? "Server not reachable."
            : err.message
          : "Failed to restore checkpoint.";
      toast.error(message);
    },
    onSettled: () => setRestoring(false),
  });

  async function handleLoadMore() {
    if (loadingMore || !hasMore) return;
    setLoadingMore(true);
    try {
      const nextRes = await listChapterCheckpoints(chapterId, {
        page: nextPageToLoad,
        pageSize: PAGE_SIZE,
        label: filter === "all" ? undefined : filter,
      });
      setExtraItems((prev) => [...prev, ...nextRes.items]);
      setNextPageToLoad((p) => p + 1);
    } catch {
      toast.error("Failed to load more checkpoints");
    } finally {
      setLoadingMore(false);
    }
  }

  async function handleConfirmRestore() {
    if (!restoreTarget) return;
    restoreMutation.mutate(restoreTarget.id);
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="right"
        className="w-full sm:max-w-[420px] lg:max-w-[480px] p-0 gap-0 flex flex-col"
      >
        {/* ── Header ── */}
        <SheetHeader className="px-4 py-3 border-b border-zinc-200 dark:border-zinc-800 flex flex-row items-center gap-2 space-y-0">
          <History className="h-4 w-4 text-orange-500 shrink-0" />
          <SheetTitle className="text-sm font-semibold">
            Checkpoints
            {totalCount > 0 && (
              <span className="ml-1.5 text-xs text-zinc-500 dark:text-zinc-400 font-normal">
                ({totalCount})
              </span>
            )}
          </SheetTitle>
        </SheetHeader>
        <SheetDescription className="sr-only">
          Chapter checkpoints — auto-saved and manual save points
        </SheetDescription>

        {/* ── Filter tabs ── */}
        <div className="px-4 py-2 border-b border-zinc-200 dark:border-zinc-800 flex items-center gap-1">
          {FILTERS.map((f) => (
            <button
              key={f.value}
              type="button"
              onClick={() => setFilter(f.value)}
              className={cn(
                "px-3 py-1.5 text-xs font-medium rounded-md transition-colors",
                filter === f.value
                  ? "bg-orange-100 text-orange-700 dark:bg-orange-500/15 dark:text-orange-400"
                  : "text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800"
              )}
            >
              {f.label}
            </button>
          ))}
        </div>

        {/* ── List (scrollable) ── */}
        <div className="flex-1 overflow-y-auto px-4 py-4">
          {isLoading ? (
            <CheckpointSkeleton />
          ) : isError ? (
            <div className="flex flex-col items-center justify-center gap-3 py-8 text-center">
              <AlertCircle className="h-8 w-8 text-orange-500" />
              <p className="text-sm font-medium text-zinc-700 dark:text-zinc-200">
                Couldn&apos;t load checkpoints
              </p>
              <Button variant="outline" size="sm" onClick={() => refetch()}>
                Retry
              </Button>
            </div>
          ) : allItems.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-3 py-12 text-center">
              <div className="rounded-full bg-zinc-100 dark:bg-zinc-900 p-4">
                <Inbox className="h-8 w-8 text-zinc-400" />
              </div>
              <p className="text-sm font-medium text-zinc-700 dark:text-zinc-200">
                No checkpoints yet
              </p>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Your changes will be auto-saved every 60 seconds while you edit.
              </p>
            </div>
          ) : (
            <div className="flex flex-col gap-3">
              {allItems.map((cp) => (
                <CheckpointItem
                  key={cp.id}
                  checkpoint={cp}
                  onRestore={() => setRestoreTarget(cp)}
                />
              ))}
              {hasMore && (
                <div className="flex justify-center pt-2">
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={handleLoadMore}
                    disabled={loadingMore}
                    className="text-zinc-500 hover:text-orange-600 dark:hover:text-orange-400"
                  >
                    {loadingMore ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : null}
                    Load more
                  </Button>
                </div>
              )}
            </div>
          )}
        </div>
      </SheetContent>

      {/* ── Restore confirmation ── */}
      <AlertDialog
        open={Boolean(restoreTarget)}
        onOpenChange={(o) => {
          if (!o) setRestoreTarget(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Restore this checkpoint?</AlertDialogTitle>
            <AlertDialogDescription>
              This will replace your current edits with the version from{" "}
              <strong>
                {restoreTarget
                  ? formatRelativeTime(restoreTarget.created_at)
                  : ""}
              </strong>
              . Any unsaved changes will be lost. This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={restoring}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={async (e) => {
                e.preventDefault();
                await handleConfirmRestore();
              }}
              disabled={restoring}
              className="bg-orange-600 hover:bg-orange-700 text-white"
            >
              {restoring ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <RotateCcw className="h-3.5 w-3.5" />
              )}
              Restore
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Sheet>
  );
}

// ─── Checkpoint Item ────────────────────────────────────────────────────
function CheckpointItem({
  checkpoint,
  onRestore,
}: {
  checkpoint: ChapterCheckpointResponse;
  onRestore: () => void;
}) {
  const label = String(checkpoint.label ?? "auto");
  const labelClass = LABEL_STYLES[label] ?? LABEL_STYLES.auto;
  const titlePreview = (checkpoint.title || "").trim() || "(untitled)";

  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25 }}
      className="rounded-lg border border-zinc-200 dark:border-zinc-800 p-3 flex flex-col gap-2 hover:border-zinc-300 dark:hover:border-zinc-700 transition-colors"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span
            className={cn(
              "px-1.5 py-0.5 text-[10px] uppercase tracking-wider font-semibold rounded",
              labelClass
            )}
          >
            {label}
          </span>
          <span className="text-xs text-zinc-400 dark:text-zinc-500">
            {formatRelativeTime(checkpoint.created_at)}
          </span>
        </div>
        <Button
          size="sm"
          variant="ghost"
          className="h-7 px-2 text-xs text-zinc-500 hover:text-orange-600 dark:hover:text-orange-400 hover:bg-orange-50 dark:hover:bg-orange-500/10 gap-1"
          onClick={onRestore}
        >
          <RotateCcw className="h-3 w-3" />
          Restore
        </Button>
      </div>
      <p className="text-sm text-zinc-700 dark:text-zinc-300 truncate font-medium">
        {titlePreview}
      </p>
      <p className="text-xs text-zinc-400 dark:text-zinc-500">
        {checkpoint.paragraph_count} paragraph
        {checkpoint.paragraph_count === 1 ? "" : "s"}
        {" · "}
        {checkpoint.word_count} word{checkpoint.word_count === 1 ? "" : "s"}
      </p>
    </motion.div>
  );
}

// ─── Skeleton ───────────────────────────────────────────────────────────
function CheckpointSkeleton() {
  return (
    <div className="flex flex-col gap-3">
      {Array.from({ length: 3 }).map((_, i) => (
        <div
          key={i}
          className="rounded-lg border border-zinc-200 dark:border-zinc-800 p-3 flex flex-col gap-2"
        >
          <div className="flex items-center gap-2">
            <Skeleton className="h-4 w-12" />
            <Skeleton className="h-3 w-16" />
          </div>
          <Skeleton className="h-4 w-3/4" />
          <Skeleton className="h-3 w-1/2" />
        </div>
      ))}
    </div>
  );
}
