"use client";

import { memo, useState, useMemo, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Loader2, ChevronDown, ChevronUp, Send } from "lucide-react";
import { toast } from "sonner";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
import { listReplies, createComment, deleteComment } from "@/lib/api/comments";
import { getCommentLikeStatus, toggleCommentLike } from "@/lib/api/comment-likes";
import { buildUserPath } from "@/lib/router";
import { ApiError, type BookCommentResponse } from "@/types/api";
import { CommentActions } from "@/components/comment/comment-actions";

// Query keys — centralised for targeted invalidation.
const QK_COMMENTS = (bookId: string) => ["book-comments", bookId] as const;
const QK_REPLIES = (bookId: string, commentId: string) =>
  ["comment-replies", bookId, commentId] as const;

const REPLIES_STALE_TIME = 5 * 60 * 1000;
const REPLIES_PAGE_SIZE = 500;

// Per-depth display limit for the DIRECT children of a comment whose own
// depth is `d`. Index = the comment's own depth; value = how many of its
// direct children are shown before a "Load more" button appears.
//   depth 0 (top-level) → children are depth-1 replies → show 10
//   depth 1             → children are depth-2 replies → show 5
//   depth 2             → children are depth-3 replies → show 5
//   depth 3 (max depth) → no children possible (backend caps depth at 3)
//                          → value unused
const REPLY_DISPLAY_LIMITS = [10, 5, 5, 5];

function getReplyDisplayLimit(depth: number): number {
  return REPLY_DISPLAY_LIMITS[depth] ?? 5;
}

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

function userInitials(userId: string) {
  return userId.slice(0, 2).toUpperCase();
}

function buildReplyTree(
  replies: BookCommentResponse[]
): Map<string, BookCommentResponse[]> {
  const tree = new Map<string, BookCommentResponse[]>();
  for (const reply of replies) {
    const parentId = reply.parent_id ?? "";
    const siblings = tree.get(parentId);
    if (siblings) {
      siblings.push(reply);
    } else {
      tree.set(parentId, [reply]);
    }
  }
  return tree;
}

interface CommentItemProps {
  bookId: string;
  comment: BookCommentResponse;
  currentUserId?: string;
  isAuthenticated: boolean;
  depth?: number;
  replyTree?: Map<string, BookCommentResponse[]>;
  onRepliesCountChange?: (commentId: string, count: number) => void;
}

function CommentItemInner({
  bookId,
  comment,
  currentUserId,
  isAuthenticated,
  depth = 0,
  replyTree: parentReplyTree,
  onRepliesCountChange,
}: CommentItemProps) {
  const isOwner = Boolean(currentUserId && comment.user_id === currentUserId);
  const [showReplyForm, setShowReplyForm] = useState(false);
  const [replyContent, setReplyContent] = useState("");
  const hasNestedChildren =
    depth > 0 && (parentReplyTree?.get(comment.id)?.length ?? 0) > 0;
  const [showReplies, setShowReplies] = useState(
    depth === 0 || hasNestedChildren
  );

  const [visibleReplies, setVisibleReplies] = useState(() =>
    getReplyDisplayLimit(depth)
  );

  const queryClient = useQueryClient();
  const shouldFetchReplies = depth === 0 && showReplies;

  const {
    data: repliesData,
    isLoading: repliesLoading,
    isError: repliesError,
  } = useQuery({
    queryKey: QK_REPLIES(bookId, comment.id),
    queryFn: () => listReplies(bookId, comment.id, 1, REPLIES_PAGE_SIZE),
    enabled: shouldFetchReplies,
    staleTime: REPLIES_STALE_TIME,
    retry: 1,
    throwOnError: false,
  });

  useEffect(() => {
    if (depth === 0 && onRepliesCountChange) {
      onRepliesCountChange(comment.id, repliesData?.items.length ?? 0);
    }
  }, [depth, comment.id, repliesData, onRepliesCountChange]);

  const replyTree = useMemo(
    () => buildReplyTree(repliesData?.items ?? []),
    [repliesData]
  );

  const directReplies =
    depth === 0
      ? replyTree.get(comment.id) ?? []
      : parentReplyTree?.get(comment.id) ?? [];

  const visibleDirectReplies = directReplies.slice(0, visibleReplies);
  const hiddenCount = Math.max(0, directReplies.length - visibleReplies);
  const nextBatch = Math.min(getReplyDisplayLimit(depth), hiddenCount);

  // ── Mutation: post reply ──
  const replyMutation = useMutation({
    mutationFn: (text: string) =>
      createComment(bookId, { content: text, parent_id: comment.id }),
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: ["comment-replies", bookId],
      });
      setReplyContent("");
      setShowReplyForm(false);
      setShowReplies(true);
      setVisibleReplies((c) => c + 1);
      toast.success("Reply posted");
    },
    onError: (err) => {
      const message =
        err instanceof ApiError
          ? err.code === 0
            ? "Server not reachable, try again later."
            : err.message
          : "Failed to post reply.";
      toast.error(message);
    },
  });

  function handleReply() {
    const text = replyContent.trim();
    if (!text || replyMutation.isPending) return;
    replyMutation.mutate(text);
  }

  // ── Mutation: delete comment (owner only) ──
  const deleteMutation = useMutation({
    mutationFn: () => deleteComment(bookId, comment.id),
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: ["comment-replies", bookId],
      });
      if (depth === 0) {
        queryClient.invalidateQueries({ queryKey: QK_COMMENTS(bookId) });
      }
      toast.success("Comment deleted");
    },
    onError: (err) => {
      const message =
        err instanceof ApiError
          ? err.code === 0
            ? "Server not reachable, try again later."
            : err.message
          : "Failed to delete comment.";
      toast.error(message);
    },
  });

  // ── Like status ──
  const { data: likeStatus } = useQuery({
    queryKey: ["comment-likes", "book", bookId, comment.id],
    queryFn: () => getCommentLikeStatus("book", bookId, comment.id),
    enabled: Boolean(bookId) && Boolean(comment.id),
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
    mutationFn: () => toggleCommentLike("book", bookId, comment.id),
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
    <div className="flex flex-col gap-2">
      {/* Comment row. */}
      <div className="flex items-start gap-3 rounded-md -mx-1.5 px-1.5 py-1.5 transition-colors hover:bg-zinc-50 dark:hover:bg-zinc-900/50">
        {/* Avatar. When the comment belongs to the current user, render
            a plain non-clickable Avatar (no profile redirect). */}
        {isOwner ? (
          <Avatar className="h-9 w-9 shrink-0" aria-hidden>
            {comment.user?.avatar_url && (
              <AvatarImage src={comment.user.avatar_url} alt={comment.user?.display_name || "User"} />
            )}
            <AvatarFallback className="bg-orange-100 text-orange-700 dark:bg-orange-500/20 dark:text-orange-400 text-[11px] font-semibold">
              {comment.user?.display_name
                ? comment.user.display_name.slice(0, 2).toUpperCase()
                : userInitials(comment.user_id)}
            </AvatarFallback>
          </Avatar>
        ) : (
          <a
            href={comment.user?.username ? buildUserPath(comment.user.username) : "/"}
            className="shrink-0"
            aria-label={`View ${comment.user?.display_name || "user"}'s profile`}
          >
            <Avatar className="h-9 w-9 shrink-0">
              {comment.user?.avatar_url && (
                <AvatarImage src={comment.user.avatar_url} alt={comment.user?.display_name || "User"} />
              )}
              <AvatarFallback className="bg-orange-100 text-orange-700 dark:bg-orange-500/20 dark:text-orange-400 text-[11px] font-semibold">
                {comment.user?.display_name
                  ? comment.user.display_name.slice(0, 2).toUpperCase()
                  : userInitials(comment.user_id)}
              </AvatarFallback>
            </Avatar>
          </a>
        )}

        {/* Comment body */}
        <div className="flex-1 min-w-0 flex flex-col gap-0.5">
          <div className="flex items-center gap-2 flex-wrap text-xs">
            {/* Username. */}
            {isOwner ? (
              <span className="font-semibold text-orange-600 dark:text-orange-400">
                You
              </span>
            ) : (
              <a
                href={comment.user?.username ? buildUserPath(comment.user.username) : "/"}
                className="font-semibold text-zinc-900 dark:text-zinc-100 hover:underline"
              >
                {comment.user?.display_name || comment.user?.username || "User"}
              </a>
            )}
            <span className="text-zinc-400 dark:text-zinc-500">
              {formatRelativeTime(comment.created_at)}
            </span>
          </div>
          <p className="text-sm text-zinc-700 dark:text-zinc-300 leading-relaxed whitespace-pre-line break-words">
            {comment.content}
          </p>

          {/* Reply button — below content (left column). */}
          {isAuthenticated && (
            <button
              type="button"
              onClick={() => setShowReplyForm(!showReplyForm)}
              disabled={replyMutation.isPending || deleteMutation.isPending}
              className="self-start mt-0.5 text-xs font-semibold text-orange-600 dark:text-orange-400 hover:underline disabled:opacity-50 disabled:no-underline"
            >
              Reply
            </button>
          )}

          {/* Toggle replies — only at top level when replies exist. */}
          {depth === 0 && directReplies.length > 0 && (
            <Button
              size="sm"
              variant="ghost"
              className="self-start h-7 px-2 text-xs text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100"
              onClick={() => setShowReplies(!showReplies)}
              disabled={replyMutation.isPending}
            >
              {showReplies ? (
                <ChevronUp className="h-3 w-3" />
              ) : (
                <ChevronDown className="h-3 w-3" />
              )}
              {showReplies ? "Hide" : "Show"} {directReplies.length}{" "}
              {directReplies.length === 1 ? "reply" : "replies"}
            </Button>
          )}

          {/* Reply form */}
          {showReplyForm && isAuthenticated && (
            <div className="flex flex-col gap-2 mt-2">
              <Textarea
                value={replyContent}
                onChange={(e) => setReplyContent(e.target.value)}
                disabled={replyMutation.isPending}
                rows={2}
                placeholder="Write a reply..."
                className="resize-none text-sm"
                maxLength={2000}
              />
              <div className="flex items-center gap-2">
                <Button
                  size="sm"
                  className="bg-orange-500 hover:bg-orange-600 text-white"
                  onClick={handleReply}
                  disabled={replyMutation.isPending || !replyContent.trim()}
                >
                  {replyMutation.isPending ? (
                    <Loader2 className="h-3 w-3 animate-spin" />
                  ) : (
                    <Send className="h-3 w-3" />
                  )}
                  Post reply
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    setShowReplyForm(false);
                    setReplyContent("");
                  }}
                  disabled={replyMutation.isPending}
                >
                  Cancel
                </Button>
              </div>
            </div>
          )}
        </div>

        {/* Right-aligned action column: kebab (delete) + like */}
        <CommentActions
          isOwner={isOwner}
          likeCount={optimisticLikeCount}
          hasLiked={optimisticHasLiked}
          likePending={likeMutation.isPending}
          onToggleLike={() => likeMutation.mutate()}
          deleting={deleteMutation.isPending}
          onDelete={() => deleteMutation.mutate()}
        />
      </div>

      {/* Replies. */}
      {showReplies && directReplies.length > 0 && (
        <div className="relative ml-4 sm:ml-5 pl-4 sm:pl-5 border-l border-zinc-200 dark:border-zinc-800 flex flex-col gap-2">
          {repliesLoading && depth === 0 && (
            <>
              {Array.from({ length: 2 }).map((_, i) => (
                <div key={i} className="flex items-start gap-3">
                  <Skeleton className="h-8 w-8 rounded-full shrink-0" />
                  <div className="flex-1 flex flex-col gap-2 py-1">
                    <Skeleton className="h-3 w-24" />
                    <Skeleton className="h-3 w-full" />
                  </div>
                </div>
              ))}
            </>
          )}
          {repliesError && depth === 0 && (
            <p className="text-xs text-zinc-400 dark:text-zinc-500">
              Couldn&apos;t load replies.
            </p>
          )}
          {visibleDirectReplies.map((reply) => (
            <CommentItem
              key={reply.id}
              bookId={bookId}
              comment={reply}
              currentUserId={currentUserId}
              isAuthenticated={isAuthenticated}
              depth={depth + 1}
              replyTree={depth === 0 ? replyTree : parentReplyTree}
            />
          ))}
          {hiddenCount > 0 && (
            <Button
              variant="link"
              size="sm"
              className="self-start h-7 px-2 text-xs font-medium text-zinc-500 hover:text-orange-600 dark:hover:text-orange-400"
              onClick={() =>
                setVisibleReplies((c) => c + nextBatch)
              }
            >
              Load {nextBatch} more {nextBatch === 1 ? "reply" : "replies"}
            </Button>
          )}
        </div>
      )}
    </div>
  );
}

export const CommentItem = memo(CommentItemInner);
