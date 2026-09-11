"use client";

import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { motion } from "framer-motion";
import {
  Users,
  Plus,
  Pencil,
  Trash2,
  Loader2,
  Inbox,
  AlertCircle,
} from "lucide-react";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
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
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import {
  listCharactersByBook,
  deleteCharacter,
} from "@/lib/api/characters";
import { CharacterFormDialog, roleLabel, moralAlignmentLabel } from "@/components/book/character-form-dialog";
import { ApiError, type BookCharacterResponse } from "@/types/api";

interface CharacterListDialogProps {
  bookId: string;
  isAuthor: boolean;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

function CharacterSkeleton() {
  return (
    <div className="flex items-start gap-3 p-4 rounded-lg border border-zinc-200 dark:border-zinc-800">
      <Skeleton className="h-14 w-14 rounded-full shrink-0" />
      <div className="flex-1 flex flex-col gap-2">
        <Skeleton className="h-4 w-1/2" />
        <Skeleton className="h-3 w-full" />
        <Skeleton className="h-3 w-3/4" />
      </div>
    </div>
  );
}

export function CharacterListDialog({
  bookId,
  isAuthor,
  open,
  onOpenChange,
}: CharacterListDialogProps) {
  const [formOpen, setFormOpen] = useState(false);
  const [editTarget, setEditTarget] = useState<BookCharacterResponse | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<BookCharacterResponse | null>(null);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const queryClient = useQueryClient();

  const {
    data: characters,
    isLoading,
    isError,
    error,
    refetch,
  } = useQuery({
    queryKey: ["characters", bookId],
    queryFn: () => listCharactersByBook(bookId),
    enabled: open,
    retry: 1,
    throwOnError: false,
  });

  function handleEdit(char: BookCharacterResponse) {
    setEditTarget(char);
    setFormOpen(true);
  }

  function handleNew() {
    setEditTarget(null);
    setFormOpen(true);
  }

  function handleDelete(char: BookCharacterResponse) {
    setDeleteTarget(char);
    setDeleteOpen(true);
  }

  async function confirmDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await deleteCharacter(deleteTarget.id);
      await queryClient.invalidateQueries({ queryKey: ["characters", bookId] });
      toast.success("Character deleted");
    } catch (err) {
      const message =
        err instanceof ApiError
          ? err.code === 0
            ? "Server not reachable, try again later."
            : err.message
          : "Failed to delete character.";
      toast.error(message);
    } finally {
      setDeleting(false);
      setDeleteOpen(false);
      setDeleteTarget(null);
    }
  }

  function initials(name: string) {
    return name.split(" ").map((p) => p[0]).join("").slice(0, 2).toUpperCase();
  }

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="sm:max-w-lg max-h-[85vh] overflow-hidden flex flex-col">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Users className="h-5 w-5 text-orange-500" />
              Main Characters
            </DialogTitle>
            <DialogDescription>
              The main characters featured in this book.
            </DialogDescription>
          </DialogHeader>

          {/* New character button (author-only) */}
          {isAuthor && (
            <div className="flex justify-end">
              <Button
                size="sm"
                className="bg-orange-500 hover:bg-orange-600 text-white"
                onClick={handleNew}
              >
                <Plus className="h-4 w-4" />
                New Character
              </Button>
            </div>
          )}

          {/* Content area */}
          <div className="flex-1 overflow-y-auto -mx-1 px-1">
            {isLoading && (
              <div className="flex flex-col gap-3 py-2">
                {Array.from({ length: 3 }).map((_, i) => (
                  <CharacterSkeleton key={i} />
                ))}
              </div>
            )}

            {isError && (
              <div className="flex flex-col items-center justify-center gap-3 py-12 text-center">
                <AlertCircle className="h-8 w-8 text-orange-500" />
                <div>
                  <p className="text-sm font-medium text-zinc-700 dark:text-zinc-200">
                    Couldn&apos;t load characters
                  </p>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
                    {error instanceof ApiError && error.code === 0
                      ? "Server not reachable."
                      : error instanceof ApiError
                      ? error.message
                      : "Something went wrong."}
                  </p>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => refetch()}
                >
                  Retry
                </Button>
              </div>
            )}

            {!isLoading && !isError && characters && characters.length === 0 && (
              <div className="flex flex-col items-center justify-center gap-3 py-12 text-center">
                <div className="rounded-full bg-zinc-100 dark:bg-zinc-900 p-4">
                  <Inbox className="h-8 w-8 text-zinc-400" />
                </div>
                <div>
                  <p className="text-sm font-medium text-zinc-700 dark:text-zinc-200">
                    No characters yet
                  </p>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
                    {isAuthor
                      ? "Add your main characters to introduce them to readers."
                      : "This book doesn't have any main characters yet."}
                  </p>
                </div>
              </div>
            )}

            {!isLoading && !isError && characters && characters.length > 0 && (
              <div className="flex flex-col gap-3 py-2">
                {characters.map((char, i) => (
                  <motion.div
                    key={char.id}
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{
                      duration: 0.3,
                      ease: [0.22, 1, 0.36, 1],
                      delay: Math.min(i * 0.04, 0.3),
                    }}
                    className="group flex items-start gap-3 p-4 rounded-lg border border-zinc-200 dark:border-zinc-800 hover:border-orange-200 dark:hover:border-orange-900/50 hover:shadow-sm transition-all"
                  >
                    {/* Avatar */}
                    <div className="h-14 w-14 rounded-full overflow-hidden border border-zinc-200 dark:border-zinc-800 bg-zinc-100 dark:bg-zinc-900 shrink-0 flex items-center justify-center">
                      {char.photo_url ? (
                        <img
                          src={char.photo_url}
                          alt={char.name}
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <span className="text-sm font-semibold text-orange-600 dark:text-orange-400">
                          {initials(char.name)}
                        </span>
                      )}
                    </div>

                    {/* Name + role + moral alignment + description */}
                    <div className="flex-1 min-w-0 flex flex-col gap-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="font-semibold text-zinc-900 dark:text-zinc-100 line-clamp-1">
                          {char.name}
                        </h3>
                        {char.role && (
                          <Badge
                            variant="secondary"
                            className="bg-orange-50 dark:bg-orange-500/10 text-orange-700 dark:text-orange-400 font-normal text-[10px] h-5"
                          >
                            {roleLabel(char.role)}
                          </Badge>
                        )}
                        {char.moral_alignment && (
                          <Badge
                            variant="secondary"
                            className="bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 font-normal text-[10px] h-5"
                          >
                            {moralAlignmentLabel(char.moral_alignment)}
                          </Badge>
                        )}
                      </div>
                      {char.description && (
                        <p className="text-sm text-zinc-600 dark:text-zinc-400 line-clamp-3 leading-relaxed">
                          {char.description}
                        </p>
                      )}
                    </div>

                    {/* Author-only edit/delete */}
                    {isAuthor && (
                      <div className="flex items-center gap-1 shrink-0">
                        <Button
                          size="icon"
                          variant="ghost"
                          className="h-7 w-7 text-zinc-400 hover:text-orange-600 dark:hover:text-orange-400 hover:bg-orange-50 dark:hover:bg-orange-500/10"
                          onClick={() => handleEdit(char)}
                          aria-label={`Edit ${char.name}`}
                          title="Edit"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          size="icon"
                          variant="ghost"
                          className="h-7 w-7 text-zinc-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/10"
                          onClick={() => handleDelete(char)}
                          aria-label={`Delete ${char.name}`}
                          title="Delete"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    )}
                  </motion.div>
                ))}
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>

      {/* Create/edit character form dialog (author-only) */}
      {isAuthor && (
        <CharacterFormDialog
          bookId={bookId}
          character={editTarget}
          open={formOpen}
          onOpenChange={(o) => {
            setFormOpen(o);
            if (!o) setEditTarget(null);
          }}
        />
      )}

      {/* Delete confirmation */}
      <AlertDialog open={deleteOpen} onOpenChange={setDeleteOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete character?</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently delete{" "}
              <strong>{deleteTarget?.name}</strong> from this book.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={confirmDelete}
              disabled={deleting}
              className="bg-rose-600 hover:bg-rose-700 text-white"
            >
              {deleting && <Loader2 className="h-4 w-4 animate-spin" />}
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
