"use client";

import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Bookmark,
  BookmarkCheck,
  ChevronDown,
  Plus,
  Check,
  Loader2,
  FolderPlus,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuLabel,
} from "@/components/ui/dropdown-menu";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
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
  const [newFolderDialogOpen, setNewFolderDialogOpen] = useState(false);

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
  const singleFolderId = foldersQuery.data?.length === 1
    ? foldersQuery.data[0]?.id
    : undefined;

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
            ? "unable to reach server."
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

  function handleToggle() {
    if (!isAuthenticated) return;
    if (isBookmarked) {
      removeMutation.mutate(undefined);
    } else {
      addMutation.mutate("");
    }
  }

  function handleFolderToggle(folder: BookmarkFolder) {
    if (isFolderBookmarked(folder)) {
      removeMutation.mutate(folder.id);
    } else {
      addMutation.mutate(folder.id);
    }
  }

  async function handleCreateFolder(name: string) {
    try {
      const newFolder = await createFolderMutation.mutateAsync(name);
      addMutation.mutate(newFolder.id);
      setNewFolderDialogOpen(false);
      toast.success(`Folder "${newFolder.name}" created`);
    } catch {
    }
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

  // ── Split button: main toggle + caret dropdown ──
  return (
    <>
      <div className="flex shadow-sm">
        {/* Main button — toggle based on isBookmarked (from API + folder fallback) */}
        <Button
          type="button"
          onClick={handleToggle}
          disabled={pending}
          variant={isBookmarked ? "default" : "outline"}
          className={cn(
            "rounded-r-none gap-1.5 hover:-translate-y-0.5 transition-all",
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
          <span className="sm:hidden">
            {isBookmarked ? "Saved" : "Save"}
          </span>
        </Button>

        {/* Caret — opens folder dropdown */}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              type="button"
              disabled={pending || foldersQuery.isLoading}
              variant={isBookmarked ? "default" : "outline"}
              className={cn(
                "rounded-l-none border-l-0 px-2 hover:-translate-y-0.5 transition-all",
                isBookmarked &&
                  "bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-200 dark:hover:bg-zinc-700 border border-zinc-200 dark:border-zinc-700"
              )}
              aria-label="Bookmark folder options"
            >
              {foldersQuery.isLoading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <ChevronDown className="h-4 w-4" />
              )}
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-64">
            <DropdownMenuLabel className="text-xs text-zinc-500 dark:text-zinc-400">
              Save to folders
            </DropdownMenuLabel>
            <DropdownMenuSeparator />

            {/* Folder list — each item is a toggle (add/remove) */}
            {foldersQuery.data?.map((folder) => {
              const isInFolder = isFolderBookmarked(folder);
              const isPendingThis =
                (addMutation.isPending &&
                  (addMutation.variables === folder.id ||
                    (addMutation.variables === "" && folder.is_default))) ||
                (removeMutation.isPending &&
                  removeMutation.variables === folder.id);

              return (
                <DropdownMenuItem
                  key={folder.id}
                  onSelect={(e) => {
                    e.preventDefault();
                    handleFolderToggle(folder);
                  }}
                  disabled={pending}
                  className="flex items-center gap-2 cursor-pointer"
                >
                  {isPendingThis ? (
                    <Loader2 className="h-4 w-4 text-orange-500 shrink-0 animate-spin" />
                  ) : isInFolder ? (
                    <Check className="h-4 w-4 text-orange-500 shrink-0" />
                  ) : (
                    <span className="h-4 w-4 shrink-0" />
                  )}
                  <span className="truncate flex-1">{folder.name}</span>
                  <span className="text-xs text-zinc-400 dark:text-zinc-500 ml-auto pl-2">
                    {folder.bookmark_count}
                  </span>
                </DropdownMenuItem>
              );
            })}

            {foldersQuery.data?.length === 0 && (
              <div className="px-3 py-4 text-center text-xs text-zinc-400 dark:text-zinc-500">
                No folders yet
              </div>
            )}

            <DropdownMenuSeparator />
            <DropdownMenuItem
              onSelect={(e) => {
                e.preventDefault();
                setNewFolderDialogOpen(true);
              }}
              className="flex items-center gap-2 cursor-pointer text-orange-600 dark:text-orange-400 focus:text-orange-700 dark:focus:text-orange-300"
            >
              <Plus className="h-4 w-4" />
              New Folder
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      {/* New Folder dialog */}
      <NewFolderDialog
        open={newFolderDialogOpen}
        onOpenChange={setNewFolderDialogOpen}
        onSubmit={handleCreateFolder}
        submitting={createFolderMutation.isPending}
      />
    </>
  );
}

// ─── New Folder dialog (inline) ────────────────────────────────────────────
function NewFolderDialog({
  open,
  onOpenChange,
  onSubmit,
  submitting,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSubmit: (name: string) => void;
  submitting: boolean;
}) {
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);

  function handleSubmit() {
    const trimmed = name.trim();
    if (!trimmed) {
      setError("Folder name is required.");
      return;
    }
    if (trimmed.length > 100) {
      setError("Folder name must be at most 100 characters.");
      return;
    }
    setError(null);
    onSubmit(trimmed);
  }

  function handleOpenChange(next: boolean) {
    onOpenChange(next);
    if (!next && !submitting) {
      setName("");
      setError(null);
    }
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <FolderPlus className="h-5 w-5 text-orange-500" />
            New Folder
          </DialogTitle>
          <DialogDescription>
            Create a new bookmark folder and save this book to it.
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-col gap-1.5 py-2">
          <Label htmlFor="bookmark-folder-name">Folder name</Label>
          <Input
            id="bookmark-folder-name"
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value.slice(0, 100))}
            placeholder="e.g. Favorites, To Read Later..."
            disabled={submitting}
            maxLength={100}
            autoFocus
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                handleSubmit();
              }
            }}
          />
          <div className="flex items-center justify-between gap-2">
            {error ? (
              <p className="text-xs text-rose-600 dark:text-rose-400">{error}</p>
            ) : (
              <span />
            )}
            <span className="text-xs text-zinc-400 dark:text-zinc-500 ml-auto">
              {name.length}/100
            </span>
          </div>
        </div>

        <DialogFooter>
          <Button
            variant="outline"
            onClick={() => handleOpenChange(false)}
            disabled={submitting}
          >
            Cancel
          </Button>
          <Button
            onClick={handleSubmit}
            disabled={submitting || !name.trim()}
            className="bg-orange-500 hover:bg-orange-600 text-white"
          >
            {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
            {submitting ? "Creating..." : "Create & Save"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
