"use client";

import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Bookmark,
  BookmarkCheck,
  X,
  Plus,
  Check,
  Loader2,
  FolderPlus,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Popover,
  PopoverTrigger,
  PopoverContent,
} from "@/components/ui/popover";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ScrollArea } from "@/components/ui/scroll-area";
import { useAuthStore } from "@/stores/auth-store";
import { ROUTES } from "@/lib/router";
import {
  getBookmarkStatus,
  getBookmarkFolders,
  addBookmark,
  removeBookmark,
  createBookmarkFolder,
  QK_BOOKMARK_FOLDERS,
  QK_BOOKMARK_STATUS,
} from "@/lib/api/bookmarks";
import {
  ApiError,
  type BookmarkFolder,
  type BookmarkStatus,
  type BookmarkFolderRef,
} from "@/types/api";
import { cn } from "@/lib/utils";

// ─── BookmarkButton ────────────────────────────────────────────────────────
interface BookmarkButtonProps {
  bookId: string;
}

export function BookmarkButton({ bookId }: BookmarkButtonProps) {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const queryClient = useQueryClient();

  // ── Local UI state ──
  const [popoverOpen, setPopoverOpen] = useState(false);
  const [showNewFolderForm, setShowNewFolderForm] = useState(false);
  const [newFolderName, setNewFolderName] = useState("");
  const [newFolderError, setNewFolderError] = useState<string | null>(null);

  // ── Queries ──
  const statusQuery = useQuery({
    queryKey: QK_BOOKMARK_STATUS(bookId),
    queryFn: () => getBookmarkStatus(bookId),
    enabled: Boolean(bookId) && isAuthenticated,
    staleTime: 30_000,
    retry: 1,
    throwOnError: false,
  });

  const foldersQuery = useQuery({
    queryKey: QK_BOOKMARK_FOLDERS,
    queryFn: getBookmarkFolders,
    enabled: isAuthenticated,
    staleTime: 60_000,
    retry: 1,
    throwOnError: false,
  });

  // ── Derived state (single source of truth) ──
  const folderIds: string[] =
    statusQuery.data?.folders?.map((f) => f.folder_id) ?? [];
  const isBookmarked =
    Boolean(statusQuery.data?.bookmarked) || folderIds.length > 0;

  // ── Per-folder bookmark state ──
  const hasExplicitFolders = folderIds.length > 0;
  const singleFolderId =
    foldersQuery.data?.length === 1 ? foldersQuery.data[0]?.id : undefined;

  function isFolderBookmarked(folder: BookmarkFolder): boolean {
    if (folderIds.includes(folder.id)) return true;
    if (isBookmarked && !hasExplicitFolders) {
      if (folder.is_default) return true;
      if (singleFolderId && folder.id === singleFolderId) return true;
    }
    return false;
  }

  // ── Mutations ──
  const addMutation = useMutation({
    mutationFn: async (folderId: string) => {
      try {
        return await addBookmark(bookId, folderId || undefined);
      } catch (err) {
        if (err instanceof ApiError && err.status === 404) {
          await new Promise((r) => setTimeout(r, 500));
          return await addBookmark(bookId, folderId || undefined);
        }
        throw err;
      }
    },
    onMutate: async (folderId: string) => {
      await queryClient.cancelQueries({
        queryKey: QK_BOOKMARK_STATUS(bookId),
      });
      const prev = queryClient.getQueryData<BookmarkStatus>(
        QK_BOOKMARK_STATUS(bookId)
      );
      const actualFolderId =
        folderId ||
        foldersQuery.data?.find((f) => f.is_default)?.id ||
        "";
      const folderName =
        foldersQuery.data?.find((f) => f.id === actualFolderId)?.name ??
        "Reading List";
      const existing = prev?.folders ?? [];
      const newFolders: BookmarkFolderRef[] = existing.some(
        (f) => f.folder_id === actualFolderId
      )
        ? existing
        : [...existing, { folder_id: actualFolderId, folder_name: folderName }];
      queryClient.setQueryData<BookmarkStatus>(QK_BOOKMARK_STATUS(bookId), {
        bookmarked: newFolders.length > 0,
        folders: newFolders,
      });
      return { prev };
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: QK_BOOKMARK_STATUS(bookId) });
    },
    onError: (_err, _vars, ctx) => {
      if (ctx?.prev) {
        queryClient.setQueryData(QK_BOOKMARK_STATUS(bookId), ctx.prev);
      }
      toast.error("Failed to bookmark. Please try again.");
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: QK_BOOKMARK_FOLDERS });
    },
  });

  const removeMutation = useMutation({
    mutationFn: (folderId?: string) => removeBookmark(bookId, folderId),
    onMutate: async (folderId?: string) => {
      await queryClient.cancelQueries({
        queryKey: QK_BOOKMARK_STATUS(bookId),
      });
      const prev = queryClient.getQueryData<BookmarkStatus>(
        QK_BOOKMARK_STATUS(bookId)
      );
      const existing = prev?.folders ?? [];
      const newFolders: BookmarkFolderRef[] = folderId
        ? existing.filter((f) => f.folder_id !== folderId)
        : [];
      queryClient.setQueryData<BookmarkStatus>(QK_BOOKMARK_STATUS(bookId), {
        bookmarked: newFolders.length > 0,
        folders: newFolders,
      });
      return { prev };
    },
    onError: (_err, _vars, ctx) => {
      if (ctx?.prev) {
        queryClient.setQueryData(QK_BOOKMARK_STATUS(bookId), ctx.prev);
      }
      toast.error("Failed to remove bookmark. Please try again.");
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: QK_BOOKMARK_STATUS(bookId) });
      queryClient.invalidateQueries({ queryKey: QK_BOOKMARK_FOLDERS });
    },
  });

  const createFolderMutation = useMutation({
    mutationFn: (name: string) => createBookmarkFolder({ name }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: QK_BOOKMARK_FOLDERS });
    },
    onError: (err) => {
      const msg =
        err instanceof ApiError
          ? err.code === 0
            ? "Server tidak dapat dijangkau."
            : err.message
          : "Failed to create folder.";
      toast.error(msg);
    },
  });

  // ── Handlers ──
  const pending =
    addMutation.isPending ||
    removeMutation.isPending ||
    createFolderMutation.isPending;

  function handleFolderToggle(folder: BookmarkFolder) {
    if (isFolderBookmarked(folder)) {
      removeMutation.mutate(folder.id);
    } else {
      addMutation.mutate(folder.id);
    }
  }

  async function handleCreateFolder() {
    const trimmed = newFolderName.trim();
    if (!trimmed) {
      setNewFolderError("Folder name is required.");
      return;
    }
    if (trimmed.length > 100) {
      setNewFolderError("Folder name must be at most 100 characters.");
      return;
    }
    setNewFolderError(null);
    try {
      const newFolder = await createFolderMutation.mutateAsync(trimmed);
      addMutation.mutate(newFolder.id);
      setShowNewFolderForm(false);
      setNewFolderName("");
      toast.success(`Folder "${newFolder.name}" created`);
    } catch {
    }
  }

  function handleCancelNewFolder() {
    if (createFolderMutation.isPending) return;
    setShowNewFolderForm(false);
    setNewFolderName("");
    setNewFolderError(null);
  }

  // ── Not authenticated: render a login-link button ──
  if (!isAuthenticated) {
    return (
      <Button asChild variant="outline" className="hover:-translate-y-0.5 transition-all">
        <a href={ROUTES.LOGIN}>
          <Bookmark className="h-4 w-4" />
          Bookmark
        </a>
      </Button>
    );
  }

  // ── Loading state ──
  if (statusQuery.isLoading) {
    return (
      <Button variant="outline" disabled className="hover:transition-all">
        <Loader2 className="h-4 w-4 animate-spin" />
        <span className="hidden sm:inline">Loading...</span>
      </Button>
    );
  }

  // ── Error state ──
  if (statusQuery.isError) {
    return (
      <Button
        variant="outline"
        onClick={() => statusQuery.refetch()}
        className="hover:transition-all"
      >
        <Bookmark className="h-4 w-4" />
        <span className="hidden sm:inline">Retry</span>
      </Button>
    );
  }

  // ── Bookmark button + folder selection popover ──
  return (
    <Popover
      open={popoverOpen}
      onOpenChange={(next) => {
        if (next) setPopoverOpen(true);
      }}
    >
      <PopoverTrigger asChild>
        <Button
          type="button"
          disabled={pending}
          variant={isBookmarked ? "default" : "outline"}
          className={cn(
            "gap-1.5 hover:-translate-y-0.5 transition-all",
            isBookmarked &&
              "bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-200 dark:hover:bg-zinc-700 border border-zinc-200 dark:border-zinc-700"
          )}
        >
          {isBookmarked ? (
            <BookmarkCheck className="h-4 w-4" />
          ) : (
            <Bookmark className="h-4 w-4" />
          )}
          <span className="hidden sm:inline">
            {isBookmarked ? "Bookmarked" : "Bookmark"}
          </span>
          <span className="sm:hidden">{isBookmarked ? "Saved" : "Save"}</span>
        </Button>
      </PopoverTrigger>

      <PopoverContent
        align="end"
        sideOffset={6}
        className="w-72 p-0"
        onInteractOutside={(e) => e.preventDefault()}
        onEscapeKeyDown={(e) => e.preventDefault()}
      >
        {/* ── Header: title + close (X) ── */}
        <div className="flex items-center justify-between border-b border-zinc-200 dark:border-zinc-800 px-3 py-2.5">
          <span className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
            Save to folders
          </span>
          <button
            type="button"
            onClick={() => setPopoverOpen(false)}
            aria-label="Close bookmark popup"
            className="rounded-md p-1 text-zinc-500 hover:text-zinc-900 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:text-zinc-100 dark:hover:bg-zinc-800 transition-colors"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* ── Folder list ── */}
        <ScrollArea className="max-h-72">
          <div className="py-1">
            {foldersQuery.isLoading ? (
              <div className="flex items-center gap-2 px-3 py-4 text-sm text-zinc-500 dark:text-zinc-400">
                <Loader2 className="h-4 w-4 animate-spin" />
                Loading folders...
              </div>
            ) : foldersQuery.data && foldersQuery.data.length > 0 ? (
              foldersQuery.data.map((folder) => {
                const isInFolder = isFolderBookmarked(folder);
                const isPendingThis =
                  (addMutation.isPending &&
                    (addMutation.variables === folder.id ||
                      (addMutation.variables === "" && folder.is_default))) ||
                  (removeMutation.isPending &&
                    removeMutation.variables === folder.id);

                return (
                  <button
                    key={folder.id}
                    type="button"
                    onClick={() => handleFolderToggle(folder)}
                    disabled={pending}
                    className="flex w-full items-center gap-2 px-3 py-2 text-sm text-left hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                  >
                    {isPendingThis ? (
                      <Loader2 className="h-4 w-4 text-orange-500 shrink-0 animate-spin" />
                    ) : isInFolder ? (
                      <Check className="h-4 w-4 text-orange-500 shrink-0" />
                    ) : (
                      <span className="h-4 w-4 shrink-0" />
                    )}
                    <span className="truncate flex-1 text-zinc-900 dark:text-zinc-100">
                      {folder.name}
                    </span>
                    {folder.is_default && (
                      <span className="text-[10px] uppercase tracking-wide text-zinc-400 dark:text-zinc-500">
                        Default
                      </span>
                    )}
                    <span className="text-xs text-zinc-400 dark:text-zinc-500 ml-auto pl-2">
                      {folder.bookmark_count}
                    </span>
                  </button>
                );
              })
            ) : (
              <div className="px-3 py-4 text-center text-xs text-zinc-400 dark:text-zinc-500">
                No folders yet
              </div>
            )}
          </div>
        </ScrollArea>

        {/* ── New folder section ── */}
        <div className="border-t border-zinc-200 dark:border-zinc-800">
          {showNewFolderForm ? (
            <div className="p-3 flex flex-col gap-2">
              <Label
                htmlFor="bookmark-new-folder-name"
                className="text-xs text-zinc-500 dark:text-zinc-400"
              >
                Folder name
              </Label>
              <Input
                id="bookmark-new-folder-name"
                type="text"
                value={newFolderName}
                onChange={(e) => {
                  setNewFolderName(e.target.value.slice(0, 100));
                  if (newFolderError) setNewFolderError(null);
                }}
                placeholder="e.g. Favorites, To Read Later..."
                disabled={createFolderMutation.isPending}
                maxLength={100}
                autoFocus
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    handleCreateFolder();
                  }
                }}
              />
              <div className="flex items-center justify-between gap-2">
                {newFolderError ? (
                  <p className="text-xs text-rose-600 dark:text-rose-400">
                    {newFolderError}
                  </p>
                ) : (
                  <span className="text-xs text-zinc-400 dark:text-zinc-500">
                    {newFolderName.length}/100
                  </span>
                )}
              </div>
              <div className="flex gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleCancelNewFolder}
                  disabled={createFolderMutation.isPending}
                  className="flex-1"
                >
                  Cancel
                </Button>
                <Button
                  type="button"
                  size="sm"
                  onClick={handleCreateFolder}
                  disabled={
                    createFolderMutation.isPending || !newFolderName.trim()
                  }
                  className="flex-1 bg-orange-500 hover:bg-orange-600 text-white"
                >
                  {createFolderMutation.isPending && (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  )}
                  {createFolderMutation.isPending ? "Creating..." : "Create"}
                </Button>
              </div>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setShowNewFolderForm(true)}
              disabled={pending}
              className="flex w-full items-center gap-2 px-3 py-2.5 text-sm text-orange-600 dark:text-orange-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
            >
              <FolderPlus className="h-4 w-4" />
              New Folder
            </button>
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}
