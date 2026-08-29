"use client";

import { useState, useCallback } from "react";
import { useInfiniteQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { motion } from "framer-motion";
import { MessageSquare, Loader2, Send, Inbox, AlertCircle, ChevronDown } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
import { listCommentsByBook, createComment } from "@/lib/api/comments";
import { useAuthStore } from "@/stores/auth-store";
import { CommentItem } from "@/components/book/comment-item";
import { ApiError } from "@/types/api";

interface CommentListProps {
  bookId: string;
}

const QK_COMMENTS = (bookId: string) => ["book-comments", bookId] as const;
const COMMENTS_STALE_TIME = 2 * 60 * 1000;
const TOP_LEVEL_PAGE_SIZE = 15;

function CommentListSkeleton() {
  return (
    <div className="flex flex-col gap-4">
      {Array.from({ length: 3 }).map((_, i) => (
        <div key={i} className="flex items-start gap-3">
          <Skeleton className="h-9 w-9 rounded-full shrink-0" />
          <div className="flex-1 flex flex-col gap-2 py-1">
            <Skeleton className="h-3 w-24" />
            <Skeleton className="h-3 w-full" />
            <Skeleton className="h-3 w-3/4" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function CommentList({ bookId }: CommentListProps) {
  const user = useAuthStore((s) => s.user);
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const [content, setContent] = useState("");
  const [replyTotals, setReplyTotals] = useState<Record<string, number>>({});
  const queryClient = useQueryClient();

  const handleRepliesCountChange = useCallback(
    (commentId: string, count: number) => {
      setReplyTotals((prev) =>
        prev[commentId] === count ? prev : { ...prev, [commentId]: count }
      );
    },
    []
  );

  const {
    data,
    isLoading,
    isError,
    error,
    refetch,
    hasNextPage,
    isFetchingNextPage,
    fetchNextPage,
  } = useInfiniteQuery({
    queryKey: QK_COMMENTS(bookId),
    queryFn: ({ pageParam }) =>
      listCommentsByBook(bookId, pageParam, TOP_LEVEL_PAGE_SIZE),
    initialPageParam: 1,
    getNextPageParam: (lastPage) =>
      lastPage.page < lastPage.total_pages ? lastPage.page + 1 : undefined,
    staleTime: COMMENTS_STALE_TIME,
    retry: 1,
    throwOnError: false,
  });

  const topLevelComments = data?.pages.flatMap((p) => p.items) ?? [];
  const totalLoadedReplies = Object.values(replyTotals).reduce(
    (sum, n) => sum + n,
    0
  );
  const totalCommentCount = topLevelComments.length + totalLoadedReplies;

  // ── Mutation: create top-level comment ──
  const createMutation = useMutation({
    mutationFn: (text: string) => createComment(bookId, { content: text }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: QK_COMMENTS(bookId) });
      setContent("");
      toast.success("Comment posted");
    },
    onError: (err) => {
      const message =
        err instanceof ApiError
          ? err.code === 0
            ? "Backend not reachable. Make sure your Go backend is running."
            : err.message
          : "Failed to post comment.";
      toast.error(message);
    },
  });

  function handleSubmit() {
    const text = content.trim();
    if (!text || createMutation.isPending) return;
    createMutation.mutate(text);
  }

  return (
    <div className="flex flex-col gap-4">
      {/* Section header — count includes top-level + ALL loaded replies */}
      <div className="flex items-center gap-2">
        <MessageSquare className="h-4 w-4 text-orange-500" />
        <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
          Comments
        </h3>
        {totalCommentCount > 0 && (
          <span className="text-xs text-zinc-500 dark:text-zinc-400">
            ({totalCommentCount})
          </span>
        )}
      </div>

      {/* Write comment form (auth-only) */}
      {isAuthenticated ? (
        <div className="flex flex-col gap-2">
          <Textarea
            value={content}
            onChange={(e) => setContent(e.target.value)}
            disabled={createMutation.isPending}
            rows={3}
            placeholder="Write a comment..."
            className="resize-none text-sm"
            maxLength={2000}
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
              Post comment
            </Button>
          </div>
        </div>
      ) : (
        <div className="rounded-lg border border-dashed border-zinc-200 dark:border-zinc-800 p-4 text-center text-sm text-zinc-500 dark:text-zinc-400">
          Sign in to leave a comment.
        </div>
      )}

      {/* Comments list */}
      {isLoading ? (
        <CommentListSkeleton />
      ) : isError ? (
        <div className="flex flex-col items-center justify-center gap-3 py-12 text-center">
          <AlertCircle className="h-8 w-8 text-orange-500" />
          <div>
            <p className="text-sm font-medium text-zinc-700 dark:text-zinc-200">
              Couldn&apos;t load comments
            </p>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
              {error instanceof ApiError && error.code === 0
                ? "Backend not reachable."
                : error instanceof ApiError
                ? error.message
                : "Something went wrong."}
            </p>
          </div>
          <Button variant="outline" size="sm" onClick={() => refetch()}>
            Retry
          </Button>
        </div>
      ) : topLevelComments.length === 0 ? (
        <div className="flex flex-col items-center justify-center gap-3 py-12 text-center">
          <div className="rounded-full bg-zinc-100 dark:bg-zinc-900 p-4">
            <Inbox className="h-8 w-8 text-zinc-400" />
          </div>
          <div>
            <p className="text-sm font-medium text-zinc-700 dark:text-zinc-200">
              No comments yet
            </p>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
              Be the first to share your thoughts.
            </p>
          </div>
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          {topLevelComments.map((comment) => (
            <motion.div
              key={comment.id}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.25 }}
            >
              <CommentItem
                bookId={bookId}
                comment={comment}
                currentUserId={user?.id}
                isAuthenticated={isAuthenticated}
                depth={0}
                onRepliesCountChange={handleRepliesCountChange}
              />
            </motion.div>
          ))}

          {/* Load more top-level comments (infinite pagination) */}
          {hasNextPage && (
            <div className="flex justify-center pt-2">
              <Button
                variant="ghost"
                size="sm"
                className="text-zinc-500 hover:text-orange-600 dark:hover:text-orange-400"
                onClick={() => fetchNextPage()}
                disabled={isFetchingNextPage}
              >
                {isFetchingNextPage ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <ChevronDown className="h-3.5 w-3.5" />
                )}
                Load more comments
              </Button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
