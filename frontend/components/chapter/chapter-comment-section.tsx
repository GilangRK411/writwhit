"use client";

import { useState, useCallback, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { motion } from "framer-motion";
import {
  MessageSquare,
  Loader2,
  Send,
  Inbox,
  AlertCircle,
  ChevronDown,
  ChevronUp,
  Bookmark,
  Share2,
  Check,
  Link2,
} from "lucide-react";
import { toast } from "sonner";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
import { useAuthStore } from "@/stores/auth-store";
import {
  listChapterComments,
  listChapterReplies,
  createChapterComment,
  deleteChapterComment,
} from "@/lib/api/chapter";
import { getCommentLikeStatus, toggleCommentLike } from "@/lib/api/comment-likes";
import { ApiError, type ChapterCommentResponse } from "@/types/api";
import { buildUserPath } from "@/lib/router";
import { CommentActions } from "@/components/comment/comment-actions";

// ─── Constants ──────────────────────────────────────────────────────────

const COMMENT_PAGE_SIZE = 5;
const REPLIES_PAGE_SIZE = 10;
const QK_COMMENTS = (chapterId: string) =>
  ["chapter-comments", chapterId] as const;
const QK_REPLIES = (chapterId: string, commentId: string) =>
  ["chapter-comment-replies", chapterId, commentId] as const;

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

function displayName(comment: ChapterCommentResponse): string {
  return comment.user?.display_name || comment.user?.username || "User";
}

function profileHref(comment: ChapterCommentResponse): string {
  return comment.user?.username ? buildUserPath(comment.user.username) : "/";
}

// ─── Avatar (shared) ────────────────────────────────────────────────────
function CommentAvatar({ comment, isOwner }: { comment: ChapterCommentResponse; isOwner: boolean }) {
  if (isOwner) {
    return (
      <Avatar className="h-9 w-9 shrink-0" aria-hidden>
        {comment.user?.avatar_url && (
          <AvatarImage src={comment.user.avatar_url} alt={displayName(comment)} />
        )}
        <AvatarFallback className="bg-orange-100 text-orange-700 dark:bg-orange-500/20 dark:text-orange-400 text-[11px] font-semibold">
          {comment.user?.display_name
            ? comment.user.display_name.slice(0, 2).toUpperCase()
            : userInitials(comment.user_id)}
        </AvatarFallback>
      </Avatar>
    );
  }
  return (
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
            : userInitials(comment.user_id)}
        </AvatarFallback>
      </Avatar>
    </a>
  );
}

// ─── Name (shared) ─────────────────────────────────────────────────────
function CommentName({ comment, isOwner }: { comment: ChapterCommentResponse; isOwner: boolean }) {
  if (isOwner) {
    return (
      <span className="font-semibold text-orange-600 dark:text-orange-400">
        You
      </span>
    );
  }
  return (
    <a
      href={profileHref(comment)}
      className="font-semibold text-zinc-900 dark:text-zinc-100 hover:underline"
    >
      {displayName(comment)}
    </a>
  );
}

// ─── Share bar ──────────────────────────────────────────────────────────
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

// ─── Chapter Notes ─────────────────────────────────────────────────────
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

// ─── Reply item (depth 1 — no Reply button) ────────────────────────────
function ReplyItem({
  reply,
  currentUserId,
  chapterId,
}: {
  reply: ChapterCommentResponse;
  currentUserId?: string;
  chapterId: string;
}) {
  const isOwner = Boolean(currentUserId && reply.user_id === currentUserId);
  const queryClient = useQueryClient();
  const [deleting, setDeleting] = useState(false);

  const deleteMutation = useMutation({
    mutationFn: () => deleteChapterComment(chapterId, reply.id),
    onMutate: () => setDeleting(true),
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: ["chapter-comment-replies", chapterId],
      });
      toast.success("Reply deleted");
    },
    onError: (err) => {
      const message =
        err instanceof ApiError
          ? err.code === 0 ? "Server not reachable." : err.message
          : "Failed to delete reply.";
      toast.error(message);
    },
    onSettled: () => setDeleting(false),
  });

  // ── Like status ──
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const { data: likeStatus } = useQuery({
    queryKey: ["comment-likes", "chapter", chapterId, reply.id],
    queryFn: () => getCommentLikeStatus("chapter", chapterId, reply.id),
    enabled: Boolean(chapterId) && Boolean(reply.id) && isAuthenticated,
    staleTime: 30_000,
    retry: 1,
    throwOnError: false,
  });

  const baseLikeCount = likeStatus?.count ?? reply.like_count ?? 0;
  const baseHasLiked = likeStatus?.liked ?? reply.has_liked ?? false;
  const [optimisticLikeDelta, setOptimisticLikeDelta] = useState(0);
  const [optimisticLiked, setOptimisticLiked] = useState<boolean | null>(null);

  const optimisticLikeCount = Math.max(0, baseLikeCount + optimisticLikeDelta);
  const optimisticHasLiked = optimisticLiked ?? baseHasLiked;

  const likeMutation = useMutation({
    mutationFn: () => toggleCommentLike("chapter", chapterId, reply.id),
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
      initial={{ opacity: 0, y: 4 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2 }}
      className="flex items-start gap-3 rounded-md -mx-1.5 px-1.5 py-1.5 transition-colors hover:bg-zinc-50 dark:hover:bg-zinc-900/50 max-w-[42rem]"
    >
      <CommentAvatar comment={reply} isOwner={isOwner} />
      <div className="flex-1 min-w-0 flex flex-col gap-0.5">
        <div className="flex items-center gap-2 flex-wrap text-xs">
          <CommentName comment={reply} isOwner={isOwner} />
          <span className="text-zinc-400 dark:text-zinc-500">
            {formatRelativeTime(reply.created_at)}
          </span>
        </div>
        <p className="text-sm text-zinc-700 dark:text-zinc-300 leading-relaxed whitespace-pre-line break-words">
          {reply.content}
        </p>
      </div>
      {/* Right-aligned action column: kebab (delete) + like */}
      <CommentActions
        isOwner={isOwner}
        likeCount={optimisticLikeCount}
        hasLiked={optimisticHasLiked}
        likePending={likeMutation.isPending}
        onToggleLike={() => likeMutation.mutate()}
        deleting={deleting}
        onDelete={() => deleteMutation.mutate()}
      />
    </motion.div>
  );
}

// ─── Top-level comment item (depth 0 — has Reply button) ───────────────
function TopLevelCommentItem({
  comment,
  currentUserId,
  chapterId,
  isAuthenticated,
  onDelete,
  deleting,
  onRepliesCountChange,
}: {
  comment: ChapterCommentResponse;
  currentUserId?: string;
  chapterId: string;
  isAuthenticated: boolean;
  onDelete: () => void;
  deleting: boolean;
  onRepliesCountChange?: (commentId: string, count: number) => void;
}) {
  const isOwner = Boolean(currentUserId && comment.user_id === currentUserId);
  const [showReplyForm, setShowReplyForm] = useState(false);
  const [replyContent, setReplyContent] = useState("");
  const [showReplies, setShowReplies] = useState(true);
  const [replyPage, setReplyPage] = useState(1);
  const [allReplies, setAllReplies] = useState<ChapterCommentResponse[]>([]);
  const [replyTotal, setReplyTotal] = useState(0);
  const [loadingMoreReplies, setLoadingMoreReplies] = useState(false);
  const queryClient = useQueryClient();

  // ── Like status ──
  const { data: likeStatus } = useQuery({
    queryKey: ["comment-likes", "chapter", chapterId, comment.id],
    queryFn: () => getCommentLikeStatus("chapter", chapterId, comment.id),
    enabled: Boolean(chapterId) && Boolean(comment.id) && isAuthenticated,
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
    mutationFn: () => toggleCommentLike("chapter", chapterId, comment.id),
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

  // ── Query: fetch replies (lazy, only when expanded) ──
  const {
    isLoading: repliesLoading,
    isError: repliesError,
  } = useQuery({
    queryKey: QK_REPLIES(chapterId, comment.id),
    queryFn: async () => {
      const res = await listChapterReplies(chapterId, comment.id, 1, REPLIES_PAGE_SIZE);
      setAllReplies(res.items);
      setReplyTotal(res.total);
      setReplyPage(1);
      return res;
    },
    enabled: showReplies && Boolean(comment.id),
    retry: 1,
    throwOnError: false,
  });

  useEffect(() => {
    onRepliesCountChange?.(comment.id, replyTotal);
  }, [comment.id, replyTotal, onRepliesCountChange]);

  // ── Mutation: post reply ──
  const replyMutation = useMutation({
    mutationFn: (text: string) =>
      createChapterComment(chapterId, { content: text, parent_id: comment.id }),
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: QK_REPLIES(chapterId, comment.id),
      });
      setReplyContent("");
      setShowReplyForm(false);
      setShowReplies(true);
      toast.success("Reply posted");
    },
    onError: (err) => {
      const message =
        err instanceof ApiError
          ? err.code === 0 ? "Server not reachable." : err.message
          : "Failed to post reply.";
      toast.error(message);
    },
  });

  function handleReply() {
    const text = replyContent.trim();
    if (!text || replyMutation.isPending) return;
    replyMutation.mutate(text);
  }

  // ── Load more replies ──
  const hasMoreReplies = allReplies.length < replyTotal;

  async function handleLoadMoreReplies() {
    if (loadingMoreReplies || !hasMoreReplies) return;
    setLoadingMoreReplies(true);
    try {
      const nextRes = await listChapterReplies(
        chapterId,
        comment.id,
        replyPage + 1,
        REPLIES_PAGE_SIZE
      );
      setAllReplies((prev) => [...prev, ...nextRes.items]);
      setReplyPage((p) => p + 1);
    } catch {
      toast.error("Failed to load more replies");
    } finally {
      setLoadingMoreReplies(false);
    }
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25 }}
      className="flex flex-col gap-2"
    >
      {/* Comment row */}
      <div className="flex items-start gap-3 rounded-md -mx-1.5 px-1.5 py-1.5 transition-colors hover:bg-zinc-50 dark:hover:bg-zinc-900/50">
        <CommentAvatar comment={comment} isOwner={isOwner} />
        <div className="flex-1 min-w-0 flex flex-col gap-0.5">
          <div className="flex items-center gap-2 flex-wrap text-xs">
            <CommentName comment={comment} isOwner={isOwner} />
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
              disabled={replyMutation.isPending || deleting}
              className="self-start mt-0.5 text-xs font-semibold text-orange-600 dark:text-orange-400 hover:underline disabled:opacity-50 disabled:no-underline"
            >
              Reply
            </button>
          )}

          {/* Show/hide replies toggle — only if there are replies */}
          {replyTotal > 0 && (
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
              {showReplies ? "Hide" : "Show"} {replyTotal}{" "}
              {replyTotal === 1 ? "reply" : "replies"}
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
          deleting={deleting}
          onDelete={onDelete}
        />
      </div>

      {/* Replies — rendered inside a connector line container (like Book comments) */}
      {showReplies && replyTotal > 0 && (
        <div className="relative ml-4 sm:ml-5 pl-4 sm:pl-5 border-l border-zinc-200 dark:border-zinc-800 flex flex-col gap-2">
          {repliesLoading ? (
            <>
              {Array.from({ length: 2 }).map((_, i) => (
                <div key={i} className="flex items-start gap-2.5">
                  <Skeleton className="h-8 w-8 rounded-full shrink-0" />
                  <div className="flex-1 flex flex-col gap-2 py-1">
                    <Skeleton className="h-3 w-24" />
                    <Skeleton className="h-3 w-full" />
                  </div>
                </div>
              ))}
            </>
          ) : repliesError ? (
            <p className="text-xs text-zinc-400 dark:text-zinc-500">
              Couldn&apos;t load replies.
            </p>
          ) : (
            <>
              {allReplies.map((reply) => (
                <ReplyItem
                  key={reply.id}
                  reply={reply}
                  currentUserId={currentUserId}
                  chapterId={chapterId}
                />
              ))}
              {hasMoreReplies && (
                <Button
                  variant="link"
                  size="sm"
                  className="self-start h-7 px-2 text-xs font-medium text-zinc-500 hover:text-orange-600 dark:hover:text-orange-400"
                  onClick={handleLoadMoreReplies}
                  disabled={loadingMoreReplies}
                >
                  {loadingMoreReplies ? (
                    <Loader2 className="h-3 w-3 animate-spin" />
                  ) : null}
                  Load more replies
                </Button>
              )}
            </>
          )}
        </div>
      )}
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
  const [replyCounts, setReplyCounts] = useState<Record<string, number>>({});
  const queryClient = useQueryClient();

  const handleRepliesCountChange = useCallback(
    (commentId: string, count: number) => {
      setReplyCounts((prev) =>
        prev[commentId] === count ? prev : { ...prev, [commentId]: count }
      );
    },
    []
  );

  const totalWithReplies =
    totalCount +
    Object.values(replyCounts).reduce((sum, n) => sum + n, 0);

  // ── Query: fetch top-level comments ──
  const {
    isLoading,
    isError,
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

  // ── Mutation: create top-level comment ──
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
          ? err.code === 0 ? "Server not reachable." : err.message
          : "Failed to post comment.";
      toast.error(message);
    },
  });

  function handleSubmit() {
    const text = content.trim();
    if (!text || createMutation.isPending) return;
    createMutation.mutate(text);
  }

  // ── Mutation: delete top-level comment ──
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
          ? err.code === 0 ? "Server not reachable." : err.message
          : "Failed to delete comment.";
      toast.error(message);
    },
    onSettled: () => setDeletingId(null),
  });

  // ── Load more top-level comments ──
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
      {/* ── Action bar — Share (left) + Chapter Notes (right) ── */}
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
          {totalWithReplies > 0 && (
            <span className="text-xs text-zinc-500 dark:text-zinc-400">
              ({totalWithReplies})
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
                <TopLevelCommentItem
                  key={comment.id}
                  comment={comment}
                  currentUserId={user?.id}
                  chapterId={chapterId}
                  isAuthenticated={isAuthenticated}
                  onDelete={() => deleteMutation.mutate(comment.id)}
                  deleting={deletingId === comment.id}
                  onRepliesCountChange={handleRepliesCountChange}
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
