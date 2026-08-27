"use client";

import { memo, useState, useMemo } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { motion } from "framer-motion";
import { Reply, Trash2, Loader2, ChevronDown, ChevronUp, Send } from "lucide-react";
import { toast } from "sonner";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
import { listReplies, createComment, deleteComment } from "@/lib/api/comments";
import { ApiError, type BookCommentResponse } from "@/types/api";

// Query keys — centralised for targeted invalidation.
const QK_COMMENTS = (bookId: string) => ["book-comments", bookId] as const;
const QK_REPLIES = (bookId: string, commentId: string) =>
  ["comment-replies", bookId, commentId] as const;

// Cache time — 5 minutes. Once replies are fetched for a comment, they stay
// cached. Re-expanding the same comment doesn't re-fetch. Only mutations
// (new reply, delete) invalidate + refetch.
const REPLIES_STALE_TIME = 5 * 60 * 1000;
const REPLIES_PAGE_SIZE = 20;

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

/**
 * Build a reply tree from a flat list of ALL descendant replies (returned
 * by the backend's recursive CTE in ListReplies).
 *
 * The backend returns ALL descendants (direct children + nested replies
 * of replies) as a flat array. We group them by `parent_id` into a Map
 * so each CommentItem can look up its direct children in O(1).
 *
 * The root comment's ID is NOT in the flat list — it's the parent whose
 * replies we fetched. So the first level of children have `parent_id`
 * equal to the root comment's ID.
 */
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
  maxDepth?: number;
  /** Pre-built reply tree from parent's /replies fetch.
   *  Only passed to NESTED replies (depth > 0) — top-level comments build
   *  their own tree from their own /replies fetch. */
  replyTree?: Map<string, BookCommentResponse[]>;
}

function CommentItemInner({
  bookId,
  comment,
  currentUserId,
  isAuthenticated,
  depth = 0,
  maxDepth = 50,
  replyTree: parentReplyTree,
}: CommentItemProps) {
  const isOwner = Boolean(currentUserId && comment.user_id === currentUserId);
  const [showReplyForm, setShowReplyForm] = useState(false);
  const [replyContent, setReplyContent] = useState("");
  // Auto-expand nested replies if they have children in the parent's tree.
  // For depth 0 (top-level), start expanded. For depth > 0 (nested), check
  // if the parent's replyTree has children for this comment — if yes, expand.
  // This avoids setState-in-effect by computing the initial state directly.
  const hasNestedChildren =
    depth > 0 && (parentReplyTree?.get(comment.id)?.length ?? 0) > 0;
  const [showReplies, setShowReplies] = useState(depth === 0 || hasNestedChildren);
  const queryClient = useQueryClient();

  // ── Lazy Query: fetch replies ONLY when user expands ──
  // `enabled: showReplies` gates the fetch — if showReplies is false, NO
  // network call is made. Once expanded, the result is cached for
  // REPLIES_STALE_TIME (5 min) — re-expanding doesn't re-fetch.
  //
  // Only TOP-LEVEL comments (depth === 0) fetch replies. Nested replies
  // (depth > 0) use the tree built by their parent's reply fetch — the
  // backend's recursive CTE returns ALL descendants in ONE call per
  // top-level comment.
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

  // Build the reply tree from the flat list of ALL descendants.
  // For top-level comments: built from the /replies API response.
  // For nested replies: NOT used (they get children from parent's tree).
  const replyTree = useMemo(
    () => buildReplyTree(repliesData?.items ?? []),
    [repliesData]
  );

  // Direct children of THIS comment.
  // Top-level (depth=0): from this comment's /replies fetch (local tree).
  // Nested (depth>0): from the parent's replyTree prop (shared, no fetch).
  const directReplies =
    depth === 0
      ? replyTree.get(comment.id) ?? []
      : parentReplyTree?.get(comment.id) ?? [];

  // ── Mutation: post reply ──
  const replyMutation = useMutation({
    mutationFn: (text: string) =>
      createComment(bookId, { content: text, parent_id: comment.id }),
    onSuccess: () => {
      // Invalidate the top-level comments query (for new top-level comments)
      // AND this comment's replies query (for new replies).
      if (depth === 0) {
        queryClient.invalidateQueries({ queryKey: QK_REPLIES(bookId, comment.id) });
      } else {
        // For nested replies, invalidate the ROOT comment's replies query.
        // The root is the top-level comment (depth=0) whose /replies fetch
        // contains all descendants. We need to find the root — but we don't
        // have it here. Instead, invalidate the top-level comments query
        // which will cause a refetch of the entire tree.
        queryClient.invalidateQueries({ queryKey: QK_COMMENTS(bookId) });
      }
      setReplyContent("");
      setShowReplyForm(false);
      setShowReplies(true);
      toast.success("Reply posted");
    },
    onError: (err) => {
      const message =
        err instanceof ApiError
          ? err.code === 0
            ? "Backend not reachable. Make sure your Go backend is running."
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
      if (depth === 0) {
        queryClient.invalidateQueries({ queryKey: QK_COMMENTS(bookId) });
      } else {
        queryClient.invalidateQueries({ queryKey: QK_COMMENTS(bookId) });
      }
      toast.success("Comment deleted");
    },
    onError: (err) => {
      const message =
        err instanceof ApiError
          ? err.code === 0
            ? "Backend not reachable. Make sure your Go backend is running."
            : err.message
          : "Failed to delete comment.";
      toast.error(message);
    },
  });

  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
      className={`flex flex-col gap-2 ${depth > 0 ? "ml-6 sm:ml-10" : ""}`}
    >
      <div className="flex items-start gap-3 p-3 rounded-lg bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800">
        {/* Avatar */}
        <Avatar className="h-8 w-8 shrink-0">
          <AvatarFallback className="bg-orange-100 text-orange-700 dark:bg-orange-500/20 dark:text-orange-400 text-[10px] font-semibold">
            {userInitials(comment.user_id)}
          </AvatarFallback>
        </Avatar>

        {/* Comment body */}
        <div className="flex-1 min-w-0 flex flex-col gap-1">
          <div className="flex items-center gap-2 flex-wrap text-xs">
            <span className="font-semibold text-zinc-900 dark:text-zinc-100">
              {isOwner ? "You" : "User"}
            </span>
            <span className="text-zinc-400 dark:text-zinc-500">
              {formatRelativeTime(comment.created_at)}
            </span>
          </div>
          <p className="text-sm text-zinc-700 dark:text-zinc-300 leading-relaxed whitespace-pre-line break-words">
            {comment.content}
          </p>

          {/* Actions */}
          <div className="flex items-center gap-2 mt-1">
            {isAuthenticated && (
              <Button
                size="sm"
                variant="ghost"
                className="h-7 px-2 text-xs text-zinc-500 hover:text-orange-600 dark:hover:text-orange-400"
                onClick={() => setShowReplyForm(!showReplyForm)}
                disabled={replyMutation.isPending || deleteMutation.isPending}
              >
                <Reply className="h-3 w-3" />
                Reply
              </Button>
            )}
            {isOwner && (
              <Button
                size="sm"
                variant="ghost"
                className="h-7 px-2 text-xs text-zinc-500 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/10"
                onClick={() => deleteMutation.mutate()}
                disabled={replyMutation.isPending || deleteMutation.isPending}
              >
                {deleteMutation.isPending ? (
                  <Loader2 className="h-3 w-3 animate-spin" />
                ) : (
                  <Trash2 className="h-3 w-3" />
                )}
                Delete
              </Button>
            )}
            {/* Show replies toggle — only for top-level comments that
                have replies (or might have — we show the toggle, fetch
                happens on expand). For nested replies, the toggle only
                shows if they have children in the tree from the parent's
                fetch. */}
            {depth === 0 && (
              <Button
                size="sm"
                variant="ghost"
                className="h-7 px-2 text-xs text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100"
                onClick={() => setShowReplies(!showReplies)}
                disabled={replyMutation.isPending}
              >
                {showReplies ? (
                  <ChevronUp className="h-3 w-3" />
                ) : (
                  <ChevronDown className="h-3 w-3" />
                )}
                {showReplies ? "Hide replies" : "Show replies"}
              </Button>
            )}
          </div>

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
      </div>

      {/* Replies — rendered from the appropriate tree source:
          - Top-level (depth=0): from this comment's /replies fetch (local).
          - Nested (depth>0): from the parent's replyTree prop (shared).
          Only top-level fetches; nested items read from the shared tree.
          The toggle button is only shown for top-level comments. */}
      {showReplies && depth < maxDepth && directReplies.length > 0 && (
        <div className="flex flex-col gap-2 mt-1">
          {repliesLoading && depth === 0 && (
            <>
              {Array.from({ length: 2 }).map((_, i) => (
                <div key={i} className="flex items-start gap-3 p-3 ml-6 sm:ml-10">
                  <Skeleton className="h-8 w-8 rounded-full shrink-0" />
                  <div className="flex-1 flex flex-col gap-2">
                    <Skeleton className="h-3 w-24" />
                    <Skeleton className="h-3 w-full" />
                  </div>
                </div>
              ))}
            </>
          )}
          {repliesError && depth === 0 && (
            <p className="text-xs text-zinc-400 dark:text-zinc-500 ml-6 sm:ml-10">
              Couldn&apos;t load replies.
            </p>
          )}
          {directReplies.map((reply) => (
            <CommentItem
              key={reply.id}
              bookId={bookId}
              comment={reply}
              currentUserId={currentUserId}
              isAuthenticated={isAuthenticated}
              depth={depth + 1}
              maxDepth={maxDepth}
              replyTree={depth === 0 ? replyTree : parentReplyTree}
            />
          ))}
        </div>
      )}
    </motion.div>
  );
}

/**
 * Memoized CommentItem — prevents unnecessary re-renders.
 */
export const CommentItem = memo(CommentItemInner);
