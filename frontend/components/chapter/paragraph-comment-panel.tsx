"use client";

import { useState, useRef, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { motion } from "framer-motion";
import {
  Loader2,
  Send,
  Inbox,
  AlertCircle,
  MessageSquare,
} from "lucide-react";
import { toast } from "sonner";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
} from "@/components/ui/sheet";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
import { useAuthStore } from "@/stores/auth-store";
import { CommentActions } from "@/components/comment/comment-actions";
import { getCommentLikeStatus, toggleCommentLike } from "@/lib/api/comment-likes";
import {
  listParagraphComments,
  createParagraphComment,
  deleteParagraphComment,
  QK_PARAGRAPH_COMMENTS,
  QK_PARAGRAPH_COMMENT_COUNT,
} from "@/lib/api/chapter";
import {
  ApiError,
  type ParagraphCommentResponse,
  type ParagraphResponse,
} from "@/types/api";
import { buildUserPath } from "@/lib/router";

// ─── Constants ──────────────────────────────────────────────────────────
const COMMENT_PAGE_SIZE = 10;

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

function displayName(comment: ParagraphCommentResponse): string {
  return comment.user?.display_name || comment.user?.username || "User";
}

function profileHref(comment: ParagraphCommentResponse): string {
  return comment.user?.username ? buildUserPath(comment.user.username) : "/";
}

// ─── Comment Item ───────────────────────────────────────────────────────
function CommentItem({
  comment,
  currentUserId,
  paragraphId,
  onDelete,
  deleting,
}: {
  comment: ParagraphCommentResponse;
  currentUserId?: string;
  paragraphId: string;
  onDelete: () => void;
  deleting: boolean;
}) {
  const isOwner = Boolean(currentUserId && comment.user_id === currentUserId);

  // ── Like status ──
  const { data: likeStatus } = useQuery({
    queryKey: ["comment-likes", "paragraph", paragraphId, comment.id],
    queryFn: () => getCommentLikeStatus("paragraph", paragraphId, comment.id),
    enabled: Boolean(paragraphId) && Boolean(comment.id),
    staleTime: 30_000,
    retry: 1,
    throwOnError: false,
  });

  const baseLikeCount = likeStatus?.count ?? comment.like_count ?? 0;
  const baseHasLiked = likeStatus?.liked ?? comment.has_liked ?? false;
  const [optimisticLikeDelta, setOptimisticLikeDelta] = useState(0);
  const [optimisticLiked, setOptimisticLiked] = useState<boolean | null>(null);

  const optimisticLikeCount = Math.max(0, baseLikeCount + optimisticLikeDelta);
  const optimisticHasLiked = optimisticLiked ?? baseHasLiked;

  const likeMutation = useMutation({
    mutationFn: () => toggleCommentLike("paragraph", paragraphId, comment.id),
    onMutate: () => {
      const wasLiked = optimisticHasLiked;
      setOptimisticLiked(!wasLiked);
      setOptimisticLikeDelta((d) => d + (wasLiked ? -1 : 1));
    },
    onSuccess: (data) => {
      setOptimisticLiked(data.liked);
      setOptimisticLikeDelta(Math.max(0, data.count) - baseLikeCount);
    },
    onError: () => {
      setOptimisticLiked(null);
      setOptimisticLikeDelta(0);
      toast.error("Failed to toggle like");
    },
  });

  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25 }}
      className="flex flex-col gap-2"
    >
      <div className="flex items-start gap-3 rounded-md -mx-1.5 px-1.5 py-1.5 transition-colors hover:bg-zinc-50 dark:hover:bg-zinc-900/50">
        {isOwner ? (
          <Avatar className="h-9 w-9 shrink-0" aria-hidden>
            {comment.user?.avatar_url && (
              <AvatarImage src={comment.user.avatar_url} alt={displayName(comment)} />
            )}
            <AvatarFallback className="bg-orange-100 text-orange-700 dark:bg-orange-500/20 dark:text-orange-400 text-[11px] font-semibold">
              {comment.user?.display_name
                ? comment.user.display_name.slice(0, 2).toUpperCase()
                : (comment.user_id || "U").slice(0, 2).toUpperCase()}
            </AvatarFallback>
          </Avatar>
        ) : (
          <a
            href={profileHref(comment)}
            className="shrink-0"
            aria-label={`View ${displayName(comment)}'s profile`}
          >
            <Avatar className="h-9 w-9 shrink-0">
              {comment.user?.avatar_url && (
                <AvatarImage src={comment.user.avatar_url} alt={displayName(comment)} />
              )}
              <AvatarFallback className="bg-orange-100 text-orange-700 dark:bg-orange-500/20 dark:text-orange-400 text-[11px] font-semibold">
                {comment.user?.display_name
                  ? comment.user.display_name.slice(0, 2).toUpperCase()
                  : (comment.user_id || "U").slice(0, 2).toUpperCase()}
              </AvatarFallback>
            </Avatar>
          </a>
        )}
        <div className="flex-1 min-w-0 flex flex-col gap-0.5">
          <div className="flex items-center gap-2 flex-wrap text-xs">
            {isOwner ? (
              <span className="font-semibold text-orange-600 dark:text-orange-400">
                You
              </span>
            ) : (
              <a
                href={profileHref(comment)}
                className="font-semibold text-zinc-900 dark:text-zinc-100 hover:underline"
              >
                {displayName(comment)}
              </a>
            )}
            <span className="text-zinc-400 dark:text-zinc-500">
              {formatRelativeTime(comment.created_at)}
            </span>
          </div>
          <p className="text-sm text-zinc-700 dark:text-zinc-300 leading-relaxed whitespace-pre-line break-words">
            {comment.content}
          </p>
          {/* Reply button — below content (left column). No-op for now. */}
          <button
            type="button"
            disabled={deleting}
            onClick={() => {
              // Reply logic will be implemented in a later phase.
            }}
            className="self-start mt-0.5 text-xs font-semibold text-orange-600 dark:text-orange-400 hover:underline disabled:opacity-50 disabled:no-underline"
          >
            Reply
          </button>
        </div>
        {/* Right-aligned action column: kebab (delete) + like */}
        <CommentActions
          isOwner={isOwner}
          likeCount={optimisticLikeCount}
          hasLiked={optimisticHasLiked}
          likePending={likeMutation.isPending}
          onToggleLike={() => likeMutation.mutate()}
          deleting={deleting}
          onDelete={onDelete}
        />
      </div>
    </motion.div>
  );
}

// ─── Skeleton ───────────────────────────────────────────────────────────

function CommentSkeleton() {
  return (
    <div className="flex flex-col gap-4">
      {Array.from({ length: 3 }).map((_, i) => (
        <div key={i} className="flex items-start gap-3">
          <Skeleton className="h-9 w-9 rounded-full shrink-0" />
          <div className="flex-1 flex flex-col gap-2">
            <Skeleton className="h-3 w-24" />
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-3/4" />
          </div>
        </div>
      ))}
    </div>
  );
}

// ─── Main Panel ─────────────────────────────────────────────────────────
interface ParagraphCommentPanelProps {
  paragraph: ParagraphResponse | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function ParagraphCommentPanel({
  paragraph,
  open,
  onOpenChange,
}: ParagraphCommentPanelProps) {
  const paragraphId = paragraph?.id ?? "";
  const { user, isAuthenticated } = useAuthStore();
  const queryClient = useQueryClient();

  const [content, setContent] = useState("");
  const [allComments, setAllComments] = useState<ParagraphCommentResponse[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [page, setPage] = useState(1);
  const [loadingMore, setLoadingMore] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  // ── Query: fetch comments for the active paragraph ──
  const { isLoading, isError, refetch } = useQuery({
    queryKey: [...QK_PARAGRAPH_COMMENTS(paragraphId), "list"],
    queryFn: async () => {
      const res = await listParagraphComments(paragraphId, 1, COMMENT_PAGE_SIZE);
      setAllComments(res.items);
      setTotalCount(res.total);
      setPage(1);
      return res;
    },
    enabled: open && Boolean(paragraphId),
    retry: 1,
    throwOnError: false,
  });

  // ── Reset input when panel closes or paragraph changes ──
  useEffect(() => {
    if (!open) {
      setContent("");
    }
  }, [open, paragraphId]);

  // ── Auto-focus textarea when panel opens (auth only) ──
  useEffect(() => {
    if (open && isAuthenticated) {
      const t = setTimeout(() => textareaRef.current?.focus(), 300);
      return () => clearTimeout(t);
    }
  }, [open, isAuthenticated, paragraphId]);

  // ── Mutation: create comment ──
  const createMutation = useMutation({
    mutationFn: (text: string) =>
      createParagraphComment(paragraphId, { content: text }),
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: [...QK_PARAGRAPH_COMMENTS(paragraphId), "list"],
      });
      queryClient.invalidateQueries({
        queryKey: QK_PARAGRAPH_COMMENT_COUNT(paragraphId),
      });
      setContent("");
      toast.success("Comment posted");
    },
    onError: (err) => {
      const message =
        err instanceof ApiError
          ? err.code === 0
            ? "Server not reachable."
            : err.message
          : "Failed to post comment.";
      toast.error(message);
    },
  });

  // ── Mutation: delete comment ──
  const deleteMutation = useMutation({
    mutationFn: (commentId: string) =>
      deleteParagraphComment(paragraphId, commentId),
    onMutate: (commentId) => setDeletingId(commentId),
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: [...QK_PARAGRAPH_COMMENTS(paragraphId), "list"],
      });
      queryClient.invalidateQueries({
        queryKey: QK_PARAGRAPH_COMMENT_COUNT(paragraphId),
      });
      toast.success("Comment deleted");
    },
    onError: (err) => {
      const message =
        err instanceof ApiError
          ? err.code === 0
            ? "Server not reachable."
            : err.message
          : "Failed to delete comment.";
      toast.error(message);
    },
    onSettled: () => setDeletingId(null),
  });

  function handleSubmit() {
    const text = content.trim();
    if (!text || createMutation.isPending) return;
    createMutation.mutate(text);
  }

  const hasMore = allComments.length < totalCount;

  async function handleLoadMore() {
    if (loadingMore || !hasMore) return;
    setLoadingMore(true);
    try {
      const nextRes = await listParagraphComments(
        paragraphId,
        page + 1,
        COMMENT_PAGE_SIZE
      );
      setAllComments((prev) => [...prev, ...nextRes.items]);
      setPage((p) => p + 1);
    } catch {
      toast.error("Failed to load more comments");
    } finally {
      setLoadingMore(false);
    }
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="right"
        className="w-full sm:max-w-[420px] lg:max-w-[480px] p-0 gap-0 flex flex-col"
      >
        {/* ── Header ── */}
        <SheetHeader className="px-4 py-3 border-b border-zinc-200 dark:border-zinc-800 flex flex-row items-center gap-2 space-y-0">
          <MessageSquare className="h-4 w-4 text-orange-500 shrink-0" />
          <SheetTitle className="text-sm font-semibold">
            Comments
            {totalCount > 0 && (
              <span className="ml-1.5 text-xs text-zinc-500 dark:text-zinc-400 font-normal">
                ({totalCount})
              </span>
            )}
          </SheetTitle>
        </SheetHeader>
        <SheetDescription className="sr-only">
          Comments for this paragraph
        </SheetDescription>

        {/* ── Comment list (scrollable) ── */}
        <div className="flex-1 overflow-y-auto px-4 py-4">
          {isLoading ? (
            <CommentSkeleton />
          ) : isError ? (
            <div className="flex flex-col items-center justify-center gap-3 py-8 text-center">
              <AlertCircle className="h-8 w-8 text-orange-500" />
              <p className="text-sm font-medium text-zinc-700 dark:text-zinc-200">
                Couldn&apos;t load comments
              </p>
              <Button variant="outline" size="sm" onClick={() => refetch()}>
                Retry
              </Button>
            </div>
          ) : allComments.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-3 py-12 text-center">
              <div className="rounded-full bg-zinc-100 dark:bg-zinc-900 p-4">
                <Inbox className="h-8 w-8 text-zinc-400" />
              </div>
              <p className="text-sm font-medium text-zinc-700 dark:text-zinc-200">
                No comments yet
              </p>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Be the first to discuss this paragraph.
              </p>
            </div>
          ) : (
            <div className="flex flex-col gap-4">
              {allComments.map((comment) => (
                <CommentItem
                  key={comment.id}
                  comment={comment}
                  currentUserId={user?.id}
                  paragraphId={paragraphId}
                  onDelete={() => deleteMutation.mutate(comment.id)}
                  deleting={deletingId === comment.id}
                />
              ))}

              {/* Load more */}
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

        {/* ── Input (sticky bottom) ── */}
        <div className="border-t border-zinc-200 dark:border-zinc-800 p-3 shrink-0">
          {isAuthenticated ? (
            <div className="flex flex-col gap-2">
              <Textarea
                ref={textareaRef}
                value={content}
                onChange={(e) => setContent(e.target.value)}
                disabled={createMutation.isPending}
                rows={2}
                placeholder="Write a comment..."
                className="resize-none text-sm"
                maxLength={2000}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
                    e.preventDefault();
                    handleSubmit();
                  }
                }}
              />
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs text-zinc-400 dark:text-zinc-500">
                  {content.length}/2000
                </span>
                <Button
                  size="sm"
                  className="bg-orange-500 hover:bg-orange-600 text-white"
                  onClick={handleSubmit}
                  disabled={createMutation.isPending || !content.trim()}
                >
                  {createMutation.isPending ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Send className="h-3.5 w-3.5" />
                  )}
                  Post
                </Button>
              </div>
            </div>
          ) : (
            <div className="rounded-lg border border-dashed border-zinc-200 dark:border-zinc-800 p-3 text-center text-sm text-zinc-500 dark:text-zinc-400">
              <a
                href="/login"
                className="text-orange-600 dark:text-orange-400 hover:underline font-medium"
              >
                Sign in
              </a>{" "}
              to leave a comment.
            </div>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}
