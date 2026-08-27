"use client";

import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { motion } from "framer-motion";
import { MessageSquare, Loader2, Send, Inbox, AlertCircle } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
import { listCommentsByBook, createComment } from "@/lib/api/comments";
import { useAuthStore } from "@/stores/auth-store";
import { CommentItem } from "@/components/book/comment-item";
import { ApiError, type BookCommentResponse } from "@/types/api";

interface CommentListProps {
  bookId: string;
}

const QK_COMMENTS = (bookId: string) => ["book-comments", bookId] as const;
const COMMENTS_STALE_TIME = 2 * 60 * 1000;
const COMMENTS_PAGE_SIZE = 20;

function CommentListSkeleton() {
  return (
    <div className="flex flex-col gap-3">
      {Array.from({ length: 3 }).map((_, i) => (
        <div key={i} className="flex items-start gap-3 p-3 rounded-lg bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800">
          <Skeleton className="h-8 w-8 rounded-full shrink-0" />
          <div className="flex-1 flex flex-col gap-2">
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
  const queryClient = useQueryClient();

  // ── Query: fetch top-level comments (parent_id IS NULL) ──
  // Backend returns ONLY top-level comments. Replies are fetched lazily
  // per top-level comment via /replies endpoint (handled in CommentItem).
  const {
    data,
    isLoading,
    isError,
    error,
    refetch,
  } = useQuery({
    queryKey: QK_COMMENTS(bookId),
    queryFn: () => listCommentsByBook(bookId, 1, COMMENTS_PAGE_SIZE),
    staleTime: COMMENTS_STALE_TIME,
    retry: 1,
    throwOnError: false,
  });

  // Top-level comments = all items (backend filters parent_id IS NULL).
  const topLevelComments = data?.items ?? [];

  // ── Mutation: create comment ──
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
      {/* Section header */}
      <div className="flex items-center gap-2">
        <MessageSquare className="h-4 w-4 text-orange-500" />
        <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
          Comments
        </h3>
        {topLevelComments.length > 0 && (
          <span className="text-xs text-zinc-500 dark:text-zinc-400">
            ({topLevelComments.length})
          </span>
        )}
      </div>

      {/* Write comment form (auth-only) */}
      {isAuthenticated ? (
        <div className="flex flex-col gap-2 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-3">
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
        <div className="flex flex-col gap-2">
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
                maxDepth={50}
              />
            </motion.div>
          ))}
        </div>
      )}
    </div>
  );
}
