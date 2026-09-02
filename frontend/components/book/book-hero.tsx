"use client";

import { useRef, useState, useEffect } from "react";
import { motion } from "framer-motion";
import {
  BookOpen,
  Bookmark,
  Heart,
  CheckCircle2,
  Clock,
  Pencil,
  PenSquare,
  Users,
  X,
  Check,
  Loader2,
  Upload,
  Trash2,
  ImageIcon,
  AlertCircle,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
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
import { BookStats } from "@/components/book/book-stats";
import { CharacterListDialog } from "@/components/book/character-list-dialog";
import { TagEditor } from "@/components/book/tag-editor";
import { useBookEdit } from "@/hooks/use-book-edit";
import { useAuthStore } from "@/stores/auth-store";
import {
  getBookLikes,
  hasLikedBook,
  likeBook,
  unlikeBook,
} from "@/lib/api/likes";
import { ANCHORS, ROUTES, buildUserPath, buildChapterPath } from "@/lib/router";
import { listChaptersByBook } from "@/lib/api/chapter";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import type { BookResponse } from "@/types/api";

function categoryList(book: BookResponse): string[] {
  if (!book.categories) return [];
  return book.categories.map((c) => (typeof c === "string" ? c : c.name));
}

function tagList(book: BookResponse): string[] {
  if (!book.tags) return [];
  return book.tags.map((t) => (typeof t === "string" ? t : t.name));
}

function resolveCover(book: BookResponse): {
  className: string;
  style: React.CSSProperties;
} {
  if (book.cover_gradient) {
    return {
      className: `bg-gradient-to-br ${book.cover_gradient}`,
      style: {},
    };
  }
  if (book.cover_url) {
    if (book.cover_url.startsWith("linear-gradient")) {
      return { className: "", style: { backgroundImage: book.cover_url } };
    }
    return {
      className: "",
      style: {
        backgroundImage: `url(${book.cover_url})`,
        backgroundSize: "cover",
        backgroundPosition: "center",
      },
    };
  }
  return { className: "bg-gradient-to-br from-orange-400 to-rose-500", style: {} };
}

interface BookHeroProps {
  book: BookResponse;
  isAuthor?: boolean;
  onEditingChange?: (isEditing: boolean) => void;
}

export function BookHero({ book, isAuthor = false, onEditingChange }: BookHeroProps) {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const edit = useBookEdit({ book, enabled: isAuthor });
  const coverFileInputRef = useRef<HTMLInputElement>(null);
  const cover = resolveCover(book);
  const characterDialogOpen = useCharacterDialogState();

  // Fetch the book's chapters. 
  const { data: chaptersData } = useQuery({
    queryKey: ["chapters", book.id],
    queryFn: () => listChaptersByBook(book.id, 1, 100),
    enabled: Boolean(book.id),
    retry: 1,
    throwOnError: false,
  });
  const firstChapter = chaptersData?.items
    ?.slice()
    .sort((a, b) => (a.order ?? 0) - (b.order ?? 0))[0];

  // Notify parent when edit mode changes (for liquid glass overlay on other sections).
  useEffect(() => {
    onEditingChange?.(edit.isEditing);
  }, [edit.isEditing, onEditingChange]);

  const categories = categoryList(book);
  const tags = tagList(book);

  const authorDisplayName = book.author_name || book.author_username || "Unknown";
  const authorInitials = authorDisplayName.slice(0, 2).toUpperCase();

  // Cover preview during edit mode — use the pending upload preview if set.
  const displayCover =
    edit.isEditing && edit.coverPreview
      ? { className: "", style: { backgroundImage: `url(${edit.coverPreview})`, backgroundSize: "cover", backgroundPosition: "center" } }
      : edit.isEditing && edit.coverAction === "remove"
      ? { className: "bg-gradient-to-br from-orange-400 to-rose-500", style: {} }
      : cover;

  const renderActionButton = (
    label: string,
    icon: React.ReactNode,
    variant: "default" | "outline"
  ) => {
    if (!isAuthenticated) {
      return (
        <Button asChild variant={variant} className="hover:-translate-y-0.5 transition-all">
          <a href={ROUTES.LOGIN}>
            {icon}
            {label}
          </a>
        </Button>
      );
    }
    return (
      <Button
        variant={variant}
        className="hover:-translate-y-0.5 transition-all"
        onClick={() =>
          toast.info(`${label} is coming soon`, {
            description: "We're still wiring up the engagement backend. Check back shortly.",
          })
        }
      >
        {icon}
        {label}
      </Button>
    );
  };

  // ── Like functionality ──
  const queryClient = useQueryClient();
  const QK_LIKES = ["book-likes", book.id] as const;
  const QK_LIKED = ["book-liked", book.id] as const;

  // Fetch total like count (public).
  const { data: likesData } = useQuery({
    queryKey: QK_LIKES,
    queryFn: () => getBookLikes(book.id),
    staleTime: 30 * 1000,
    retry: 1,
    throwOnError: false,
  });

  // Fetch whether current user has liked (auth-only).
  const { data: likedData } = useQuery({
    queryKey: QK_LIKED,
    queryFn: () => hasLikedBook(book.id),
    enabled: isAuthenticated,
    staleTime: 30 * 1000,
    retry: 1,
    throwOnError: false,
  });

  const hasLiked = likedData?.liked ?? false;
  const likeCount = likesData?.count ?? book.like_count ?? 0;

  // Like mutation — optimistic update.
  const likeMutation = useMutation({
    mutationFn: () => likeBook(book.id),
    onMutate: async () => {
      // Optimistic: set liked=true, count+1 immediately.
      await queryClient.cancelQueries({ queryKey: QK_LIKED });
      await queryClient.cancelQueries({ queryKey: QK_LIKES });
      queryClient.setQueryData(QK_LIKED, { liked: true });
      queryClient.setQueryData(QK_LIKES, { count: likeCount + 1 });
    },
    onError: () => {
      // Revert on error.
      queryClient.setQueryData(QK_LIKED, { liked: false });
      queryClient.setQueryData(QK_LIKES, { count: likeCount });
      toast.error("Failed to like book.");
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: QK_LIKES });
      queryClient.invalidateQueries({ queryKey: QK_LIKED });
    },
  });

  // Unlike mutation — optimistic update.
  const unlikeMutation = useMutation({
    mutationFn: () => unlikeBook(book.id),
    onMutate: async () => {
      await queryClient.cancelQueries({ queryKey: QK_LIKED });
      await queryClient.cancelQueries({ queryKey: QK_LIKES });
      queryClient.setQueryData(QK_LIKED, { liked: false });
      queryClient.setQueryData(QK_LIKES, { count: Math.max(0, likeCount - 1) });
    },
    onError: () => {
      queryClient.setQueryData(QK_LIKED, { liked: true });
      queryClient.setQueryData(QK_LIKES, { count: likeCount });
      toast.error("Failed to unlike book.");
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: QK_LIKES });
      queryClient.invalidateQueries({ queryKey: QK_LIKED });
    },
  });

  function handleLikeToggle() {
    if (!isAuthenticated) return; 
    if (hasLiked) {
      unlikeMutation.mutate();
    } else {
      likeMutation.mutate();
    }
  }

  const isLikePending = likeMutation.isPending || unlikeMutation.isPending;

  const likeButton = !isAuthenticated ? (
    <Button asChild variant="outline" className="hover:-translate-y-0.5 transition-all">
      <a href={ROUTES.LOGIN}>
        <Heart className="h-4 w-4" />
        Like {likeCount > 0 && <span className="ml-1">{likeCount}</span>}
      </a>
    </Button>
  ) : (
    <Button
      variant={hasLiked ? "default" : "outline"}
      className={`hover:-translate-y-0.5 transition-all ${
        hasLiked ? "bg-rose-500 hover:bg-rose-600 text-white border-rose-500" : ""
      }`}
      onClick={handleLikeToggle}
      disabled={isLikePending}
    >
      <Heart className={`h-4 w-4 ${hasLiked ? "fill-current" : ""}`} />
      {hasLiked ? "Liked" : "Like"}
      {likeCount > 0 && <span className="ml-1">{likeCount}</span>}
    </Button>
  );

  const glassClass = edit.isEditing
    ? "pointer-events-none select-none blur-[1.5px] opacity-50 grayscale transition-all duration-300"
    : "transition-all duration-300";

  return (
    <section
      className={`border-b border-zinc-200 dark:border-zinc-800 transition-all duration-300 ${
        edit.isEditing
          ? "bg-zinc-100 dark:bg-zinc-900"
          : "bg-gradient-to-b from-zinc-50 to-white dark:from-zinc-900 dark:to-zinc-950"
      }`}
      aria-label={`Book details for ${book.title}`}
    >
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12 lg:py-16">
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: "-60px" }}
          transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
          className="flex flex-col sm:flex-row gap-6 sm:gap-8 lg:gap-12"
        >
          {/* Cover + Main Character button + cover edit (author-only) */}
          <div className="shrink-0 mx-auto sm:mx-0 w-48 sm:w-56 lg:w-60 flex flex-col gap-3">
            <div className="relative">
              <div
                className={`relative aspect-[3/4] w-full rounded-xl overflow-hidden shadow-xl shadow-zinc-900/10 dark:shadow-black/40 ring-1 ring-zinc-200 dark:ring-zinc-800 ${displayCover.className}`}
                style={displayCover.style}
                aria-hidden
              >
                <div className="absolute inset-0 bg-gradient-to-t from-black/50 via-transparent to-transparent" />
                {!edit.isEditing && book.is_completed && (
                  <Badge className="absolute top-3 left-3 bg-white/90 text-zinc-900 hover:bg-white/90 border-0 backdrop-blur-sm">
                    <CheckCircle2 className="h-3 w-3" />
                    Completed
                  </Badge>
                )}
                {!edit.isEditing && !book.is_completed && (
                  <Badge className="absolute top-3 left-3 bg-white/90 text-orange-600 hover:bg-white/90 border-0 backdrop-blur-sm">
                    <Clock className="h-3 w-3" />
                    Ongoing
                  </Badge>
                )}
              </div>

              {/* Cover edit overlay (author + edit mode only) */}
              {edit.isEditing && (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 rounded-xl bg-black/50 backdrop-blur-sm">
                  <input
                    ref={coverFileInputRef}
                    type="file"
                    accept="image/*"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) edit.handleCoverSelect(file);
                    }}
                    className="hidden"
                    id="book-cover-input"
                  />
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="bg-white/90 text-zinc-900 hover:bg-white border-0"
                    onClick={() => coverFileInputRef.current?.click()}
                    disabled={edit.submitting}
                  >
                    <Upload className="h-4 w-4" />
                    {(book.cover_url || book.cover_gradient) && edit.coverAction === "none"
                      ? "Change cover"
                      : "Upload cover"}
                  </Button>
                  {(book.cover_url || book.cover_gradient) && edit.coverAction !== "remove" && (
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      className="text-white hover:bg-white/20"
                      onClick={edit.handleCoverClear}
                      disabled={edit.submitting}
                    >
                      <Trash2 className="h-4 w-4" />
                      Remove cover
                    </Button>
                  )}
                  {edit.coverAction === "remove" && (
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      className="text-white hover:bg-white/20"
                      onClick={() => edit.handleCoverSelect(new File([], "dummy"))}
                      disabled={edit.submitting}
                    >
                      <X className="h-4 w-4" />
                      Undo remove
                    </Button>
                  )}
                </div>
              )}
            </div>

            {/* Main Character button — opens popup with the book's characters */}
            <div className={glassClass}>
              <Button
                variant="outline"
                className="w-full border-zinc-300 dark:border-zinc-700 hover:border-orange-300 dark:hover:border-orange-500/50 hover:text-orange-600 dark:hover:text-orange-400 hover:-translate-y-0.5 transition-all"
                onClick={() => characterDialogOpen.setOpen(true)}
                disabled={edit.isEditing}
              >
                <Users className="h-4 w-4" />
                Main Character
              </Button>
            </div>
          </div>

          {/* Info */}
          <div className="flex-1 flex flex-col gap-4 min-w-0">
            {/* Categories badges — glass when editing */}
            <div className={glassClass}>
              {categories.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {categories.map((c) => (
                    <Badge
                      key={c}
                      variant="secondary"
                      className="bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 font-normal"
                    >
                      {c}
                    </Badge>
                  ))}
                </div>
              )}
            </div>

            {/* Title — input when editing, h1 when not */}
            {edit.isEditing ? (
              <Input
                value={edit.fields.title}
                onChange={(e) => edit.setField("title", e.target.value)}
                disabled={edit.submitting}
                className="text-3xl sm:text-4xl lg:text-5xl font-bold tracking-tight h-auto py-2"
                placeholder="Book title"
              />
            ) : (
              <h1 className="text-3xl sm:text-4xl lg:text-5xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50 leading-tight">
                {edit.fields.title}
              </h1>
            )}

            {/* Author row — glass when editing */}
            <div className={glassClass}>
              <div className="flex items-center gap-3">
                <Avatar>
                  <AvatarFallback className="bg-orange-100 text-orange-700 dark:bg-orange-500/20 dark:text-orange-400 text-xs font-semibold">
                    {authorInitials}
                  </AvatarFallback>
                </Avatar>
                <div className="flex flex-col">
                  <span className="text-xs text-zinc-500 dark:text-zinc-400">by</span>
                  {book.author_username ? (
                    <a
                      href={buildUserPath(book.author_username)}
                      className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 hover:text-orange-600 dark:hover:text-orange-500 transition-colors"
                    >
                      {authorDisplayName}
                      <span className="ml-1 font-normal text-zinc-500 dark:text-zinc-400">
                        @{book.author_username}
                      </span>
                    </a>
                  ) : (
                    <span className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                      {authorDisplayName}
                    </span>
                  )}
                </div>
              </div>
            </div>

            {/* Stats — always show (not editable here) — glass when editing */}
            <div className={glassClass}>
              <BookStats book={book} />
            </div>

            {/* Description — textarea when editing, p when not */}
            {edit.isEditing ? (
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="book-description" className="text-xs text-zinc-500 dark:text-zinc-400">
                  Description
                </Label>
                <Textarea
                  id="book-description"
                  value={edit.fields.description}
                  onChange={(e) => edit.setField("description", e.target.value)}
                  disabled={edit.submitting}
                  rows={4}
                  className="resize-none"
                  placeholder="A short description of your book..."
                />
              </div>
            ) : (
              book.description && (
                <p className="text-base text-zinc-700 dark:text-zinc-300 leading-relaxed whitespace-pre-line line-clamp-6">
                  {book.description}
                </p>
              )
            )}

            {/* Adult Mode toggle (edit mode only). */}
            {edit.isEditing && (
              <div className="flex flex-col gap-2 rounded-lg border border-red-200 dark:border-red-900/50 p-3 bg-red-50/50 dark:bg-red-950/20">
                <div className="flex items-center gap-3">
                  <Switch
                    id="book-adult-mode"
                    checked={edit.fields.adult_mode}
                    onCheckedChange={(checked) => edit.setField("adult_mode", checked)}
                    disabled={edit.submitting}
                    className="data-[state=checked]:bg-red-500"
                  />
                  <div className="flex flex-col">
                    <Label htmlFor="book-adult-mode" className="text-sm font-medium cursor-pointer text-red-700 dark:text-red-400">
                      Adult Mode (18+)
                    </Label>
                    <span className="text-xs text-zinc-500 dark:text-zinc-400">
                      {edit.fields.adult_mode
                        ? "Restricted to readers aged 18 and above"
                        : "Visible to all readers"}
                    </span>
                  </div>
                </div>
                {edit.fields.adult_mode && (
                  <div className="flex items-start gap-2 rounded-md bg-red-100 dark:bg-red-950/60 border border-red-300 dark:border-red-900/60 px-3 py-2 mt-1">
                    <AlertCircle className="h-4 w-4 text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
                    <p className="text-xs text-red-700 dark:text-red-400 leading-relaxed">
                      This book can only be viewed by users aged 18 years and above. Readers under 18 will not be able to access it.
                    </p>
                  </div>
                )}
              </div>
            )}

            {/* Visibility toggle (edit mode only) */}
            {edit.isEditing && (
              <div className="flex items-center gap-3 rounded-lg border border-zinc-200 dark:border-zinc-800 p-3">
                <Switch
                  id="book-public"
                  checked={edit.fields.is_public}
                  onCheckedChange={(checked) => edit.setField("is_public", checked)}
                  disabled={edit.submitting}
                />
                <div className="flex flex-col">
                  <Label htmlFor="book-public" className="text-sm font-medium cursor-pointer">
                    Public book
                  </Label>
                  <span className="text-xs text-zinc-500 dark:text-zinc-400">
                    {edit.fields.is_public
                      ? "Visible to all readers"
                      : "Only you can see this book"}
                  </span>
                </div>
              </div>
            )}

            {/* Book status toggle (edit mode only) — ongoing → completed */}
            {edit.isEditing && (
              <div className="flex items-center gap-3 rounded-lg border border-zinc-200 dark:border-zinc-800 p-3">
                <Switch
                  id="book-completed"
                  checked={edit.fields.is_completed}
                  onCheckedChange={(checked) => edit.setField("is_completed", checked)}
                  disabled={edit.submitting}
                />
                <div className="flex flex-col">
                  <Label htmlFor="book-completed" className="text-sm font-medium cursor-pointer">
                    {edit.fields.is_completed ? "Completed" : "Ongoing"}
                  </Label>
                  <span className="text-xs text-zinc-500 dark:text-zinc-400">
                    {edit.fields.is_completed
                      ? "This book is marked as finished"
                      : "Mark as completed when the story is done"}
                  </span>
                </div>
              </div>
            )}

            {/* Tag editor (edit mode only) — search, select, create, delete tags */}
            {edit.isEditing && (
              <TagEditor
                tags={edit.fields.tags}
                onTagsChange={(tags) => edit.setField("tags", tags)}
                disabled={edit.submitting}
              />
            )}

            {/* Action buttons row */}
            {!edit.isEditing && (
              <div className="flex flex-wrap items-center gap-3 pt-2">
                {isAuthor ? (
                  <>
                    {/* Author view: Edit (toggle edit mode) + Like */}
                    <Button
                      className="bg-orange-500 hover:bg-orange-600 text-white hover:-translate-y-0.5 hover:shadow-lg hover:shadow-orange-500/30 transition-all"
                      onClick={edit.startEditing}
                    >
                      <Pencil className="h-4 w-4" />
                      Edit
                    </Button>
                    {likeButton}
                  </>
                ) : (
                  <>
                    {/* Reader view: Read Now + Bookmark + Like (+ Write Your Own if authed) */}
                    <Button asChild className="bg-orange-500 hover:bg-orange-600 text-white hover:-translate-y-0.5 hover:shadow-lg hover:shadow-orange-500/30 transition-all">
                      <a href={firstChapter ? buildChapterPath(firstChapter.id) : ANCHORS.BOOK_CHAPTERS}>
                        <BookOpen className="h-4 w-4" />
                        Read Now
                      </a>
                    </Button>
                    {renderActionButton("Bookmark", <Bookmark className="h-4 w-4" />, "outline")}
                    {likeButton}
                    {isAuthenticated && (
                      <Button asChild variant="ghost" className="hover:-translate-y-0.5 transition-all">
                        <a href={ROUTES.HOME}>
                          <PenSquare className="h-4 w-4" />
                          Write Your Own
                        </a>
                      </Button>
                    )}
                  </>
                )}
              </div>
            )}

            {/* Edit mode controls: Cancel (X) + Confirm (✓) */}
            {edit.isEditing && (
              <div className="flex items-center gap-3 pt-2">
                <Button
                  variant="outline"
                  onClick={edit.cancelEditing}
                  disabled={edit.submitting}
                  className="border-zinc-300 dark:border-zinc-700"
                >
                  <X className="h-4 w-4" />
                  Cancel
                </Button>
                <Button
                  onClick={edit.saveChanges}
                  disabled={!edit.isDirty || edit.submitting}
                  className="bg-orange-500 hover:bg-orange-600 text-white disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {edit.submitting ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Check className="h-4 w-4" />
                  )}
                  {edit.submitting ? "Saving..." : "Confirm"}
                </Button>
                {!edit.isDirty && !edit.submitting && (
                  <span className="text-xs text-zinc-400 dark:text-zinc-500">
                    Make changes to enable save
                  </span>
                )}
              </div>
            )}

            {/* Tags — display only (not editable here) — glass when editing */}
            <div className={glassClass}>
              {tags.length > 0 && (
                <div className="flex flex-wrap gap-2 pt-2 text-sm">
                  {tags.map((t) => (
                    <span
                      key={t}
                      className="text-zinc-500 dark:text-zinc-400 hover:text-orange-600 dark:hover:text-orange-500 transition-colors cursor-default"
                    >
                      #{t}
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>
        </motion.div>
      </div>

      {/* Main Character popup — fetches + manages characters for this book */}
      <CharacterListDialog
        bookId={book.id}
        isAuthor={isAuthor}
        open={characterDialogOpen.open}
        onOpenChange={characterDialogOpen.setOpen}
      />
    </section>
  );
}

function useCharacterDialogState() {
  const [open, setOpen] = useState(false);
  return { open, setOpen };
}