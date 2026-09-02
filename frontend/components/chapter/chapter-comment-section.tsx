"use client";

import { useState, useCallback } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { motion } from "framer-motion";
import {
  MessageSquare,
  Loader2,
  Send,
  Inbox,
  AlertCircle,
  ChevronDown,
  Trash2,
  Bookmark,
  Share2,
  Check,
  Link2,
} from "lucide-react";
import { toast } from "sonner";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
import { useAuthStore } from "@/stores/auth-store";
import {
  listChapterComments,
  createChapterComment,
  deleteChapterComment,
} from "@/lib/api/chapter";
import { ApiError, type ChapterCommentResponse } from "@/types/api";

// ─── Constants ──────────────────────────────────────────────────────────

const COMMENT_PAGE_SIZE = 5;
const QK_COMMENTS = (chapterId: string) =>
  ["chapter-comments", chapterId] as const;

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

function userInitials(userId: string) {
  return userId.slice(0, 2).toUpperCase();
}

// ─── Share bar (compact, horizontal) ────────────────────────────────────

function ShareBar() {
  const [copied, setCopied] = useState(false);

  const handleCopy = useCallback(async () => {
    if (typeof window === "undefined") return;
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      toast.success("Link copied to clipboard");
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error("Couldn't copy the link");
    }
  }, []);

  return (
    <div className="flex items-center gap-2">
      <div className="flex items-center gap-1 text-[11px] uppercase tracking-wider font-semibold text-zinc-400 dark:text-zinc-500">
        <Share2 className="h-3 w-3" />
        Share
      </div>
      <button
        type="button"
        onClick={handleCopy}
        className="flex items-center justify-center w-8 h-8 rounded-lg text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
        title={copied ? "Link copied!" : "Copy link"}
        aria-label="Copy link"
      >
        {copied ? (
          <Check className="h-4 w-4 text-emerald-500" />
        ) : (
          <Link2 className="h-4 w-4" />
        )}
      </button>
      <a
        href={`https://www.facebook.com/sharer/sharer.php?u=${typeof window !== "undefined" ? encodeURIComponent(window.location.href) : ""}`}
        target="_blank"
        rel="noopener noreferrer"
        className="flex items-center justify-center w-8 h-8 rounded-lg text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
        title="Share to Facebook"
      >
        <img src="/icon/facebook.png" alt="Facebook" className="h-4 w-4" />
      </a>
      <a
        href={`https://www.reddit.com/submit?url=${typeof window !== "undefined" ? encodeURIComponent(window.location.href) : ""}`}
        target="_blank"
        rel="noopener noreferrer"
        className="flex items-center justify-center w-8 h-8 rounded-lg text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
        title="Share to Reddit"
      >
        <img src="/icon/reddit.png" alt="Reddit" className="h-4 w-4" />
      </a>
      <a
        href={`https://www.tumblr.com/widgets/share/tool?canonicalUrl=${typeof window !== "undefined" ? encodeURIComponent(window.location.href) : ""}&posttype=link`}
        target="_blank"
        rel="noopener noreferrer"
        className="flex items-center justify-center w-8 h-8 rounded-lg text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
        title="Share to Tumblr"
      >
        <img src="/icon/tumblr.png" alt="Tumblr" className="h-4 w-4" />
      </a>
    </div>
  );
}

// ─── Chapter Notes (bookmark UI, no backend yet) ────────────────────────

function ChapterNotes() {
  return (
    <div className="flex items-center gap-2">
      <div className="flex items-center gap-1 text-[11px] uppercase tracking-wider font-semibold text-zinc-400 dark:text-zinc-500">
        <Bookmark className="h-3 w-3" />
        Chapter Notes
      </div>
      <span className="text-xs text-zinc-400 dark:text-zinc-500">
        Save this chapter URL for later
      </span>
      <Button
        size="sm"
        variant="outline"
        className="h-7 px-2 text-[11px] border-zinc-200 dark:border-zinc-800 text-zinc-500 dark:text-zinc-400"
        disabled
        title="Coming soon"
      >
        Save
      </Button>
    </div>
  );
}

// ─── Single comment item ────────────────────────────────────────────────

function ChapterCommentItem({
  comment,
  currentUserId,
  onDelete,
  deleting,
}: {
  comment: ChapterCommentResponse;
  currentUserId?: string;
  onDelete: () => void;
  deleting: boolean;
}) {
  const isOwner = Boolean(currentUserId && comment.user_id === currentUserId);

  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25 }}
      className="flex items-start gap-3"
    >
      <Avatar className="h-9 w-9 shrink-0">
        <AvatarFallback className="bg-orange-100 text-orange-700 dark:bg-orange-500/20 dark:text-orange-400 text-[11px] font-semibold">
          {userInitials(comment.user_id)}
        </AvatarFallback>
      </Avatar>
      <div className="flex-1 min-w-0 flex flex-col gap-0.5">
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
        {isOwner && (
          <div className="flex items-center gap-1 mt-1">
            <Button
              size="sm"
              variant="ghost"
              className="h-7 px-2 text-xs text-zinc-500 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/10"
              onClick={onDelete}
              disabled={deleting}
            >
              {deleting ? (
                <Loader2 className="h-3 w-3 animate-spin" />
              ) : (
                <Trash2 className="h-3 w-3" />
              )}
              Delete
            </Button>
          </div>
        )}
      </div>
    </motion.div>
  );
}

// ─── Comment skeleton ───────────────────────────────────────────────────

function CommentSkeleton() {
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

// ─── Main component ─────────────────────────────────────────────────────

interface ChapterCommentSectionProps {
  chapterId: string;
}

export function ChapterCommentSection({ chapterId }: ChapterCommentSectionProps) {
  const user = useAuthStore((s) => s.user);
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const [content, setContent] = useState("");
  const [page, setPage] = useState(1);
  const [allComments, setAllComments] = useState<ChapterCommentResponse[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const queryClient = useQueryClient();

  // ── Query: fetch comments ──
  const {
    isLoading,
    isError,
    error,
    refetch,
  } = useQuery({
    queryKey: QK_COMMENTS(chapterId),
    queryFn: async () => {
      const res = await listChapterComments(chapterId, 1, COMMENT_PAGE_SIZE);
      setAllComments(res.items);
      setTotalCount(res.total);
      setPage(1);
      return res;
    },
    enabled: Boolean(chapterId),
    retry: 1,
    throwOnError: false,
  });

  // ── Mutation: create comment ──
  const createMutation = useMutation({
    mutationFn: (text: string) =>
      createChapterComment(chapterId, { content: text }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: QK_COMMENTS(chapterId) });
      setContent("");
      toast.success("Comment posted");
    },
    onError: (err) => {
      const message =
        err instanceof ApiError
          ? err.code === 0
            ? "Backend not reachable."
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

  // ── Mutation: delete comment ──
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const deleteMutation = useMutation({
    mutationFn: (commentId: string) =>
      deleteChapterComment(chapterId, commentId),
    onMutate: (commentId) => setDeletingId(commentId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: QK_COMMENTS(chapterId) });
      toast.success("Comment deleted");
    },
    onError: (err) => {
      const message =
        err instanceof ApiError
          ? err.code === 0
            ? "Backend not reachable."
            : err.message
          : "Failed to delete comment.";
      toast.error(message);
    },
    onSettled: () => setDeletingId(null),
  });

  // ── Load more ──
  const [loadingMore, setLoadingMore] = useState(false);
  const hasMore = allComments.length < totalCount;

  async function handleLoadMore() {
    if (loadingMore || !hasMore) return;
    setLoadingMore(true);
    try {
      const nextRes = await listChapterComments(
        chapterId,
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
    <div className="mx-auto max-w-3xl px-4 sm:px-6 lg:px-8 py-10 flex flex-col gap-6">
      {/* ── Action bar — */}
      <div className="flex items-center justify-between gap-4 py-2 border-b border-zinc-200 dark:border-zinc-800">
        <ShareBar />
        <ChapterNotes />
      </div>

      {/* ── Comment section ── */}
      <div className="w-full flex flex-col gap-6">
        {/* Section header */}
        <div className="flex items-center gap-2">
          <MessageSquare className="h-4 w-4 text-orange-500" />
          <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
            Comments
          </h3>
          {totalCount > 0 && (
            <span className="text-xs text-zinc-500 dark:text-zinc-400">
              ({totalCount})
            </span>
          )}
        </div>

        {/* Comment form (auth only) */}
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

        {/* Comment list */}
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
          <div className="flex flex-col items-center justify-center gap-3 py-8 text-center">
            <div className="rounded-full bg-zinc-100 dark:bg-zinc-900 p-4">
              <Inbox className="h-8 w-8 text-zinc-400" />
            </div>
            <p className="text-sm font-medium text-zinc-700 dark:text-zinc-200">
              No comments yet
            </p>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Be the first to share your thoughts.
            </p>
          </div>
        ) : (
          <>
            <div className="flex flex-col gap-4">
              {allComments.map((comment) => (
                <ChapterCommentItem
                  key={comment.id}
                  comment={comment}
                  currentUserId={user?.id}
                  onDelete={() => deleteMutation.mutate(comment.id)}
                  deleting={deletingId === comment.id}
                />
              ))}
            </div>

            {/* Load more */}
            {hasMore && (
              <div className="flex justify-center">
                <Button
                  variant="ghost"
                  size="sm"
                  className="text-zinc-500 hover:text-orange-600 dark:hover:text-orange-400"
                  onClick={handleLoadMore}
                  disabled={loadingMore}
                >
                  {loadingMore ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <ChevronDown className="h-3.5 w-3.5" />
                  )}
                  Tampilkan Lainnya
                </Button>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
