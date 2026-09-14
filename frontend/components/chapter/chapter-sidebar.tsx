"use client";

import { useState, useCallback } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, UserPlus, UserCheck, Loader2, Share2 } from "lucide-react";
import { toast } from "sonner";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useAuthStore } from "@/stores/auth-store";
import {
  getFollowStatus,
  toggleFollow,
  QK_FOLLOW_STATUS,
} from "@/lib/api/follows";
import { buildUserPath } from "@/lib/router";
import { ApiError } from "@/types/api";

interface ChapterSidebarProps {
  authorName?: string | null;
  authorUserId?: string | null;
  authorPicture?: string | null;
  authorUsername?: string | null;
}

export function ChapterSidebar({
  authorName,
  authorUserId,
  authorPicture,
  authorUsername,
}: ChapterSidebarProps) {
  const [copied, setCopied] = useState(false);
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const currentUser = useAuthStore((s) => s.user);
  const queryClient = useQueryClient();

  const displayName = authorName || "Author";
  const initials = displayName.slice(0, 2).toUpperCase();
  const userId = authorUserId ?? "";
  const isOwnProfile = currentUser?.id === userId;

  const authorProfileUrl = authorUsername
    ? buildUserPath(authorUsername)
    : null;

  // ── Fetch follow status ──
  const { data: followStatus } = useQuery({
    queryKey: QK_FOLLOW_STATUS(userId),
    queryFn: () => getFollowStatus(userId),
    enabled: Boolean(userId) && isAuthenticated && !isOwnProfile,
    staleTime: 30_000,
    retry: 1,
    throwOnError: false,
  });

  // ── Optimistic follow state ──
  const [optimisticFollowing, setOptimisticFollowing] = useState<boolean | null>(null);
  const [followPending, setFollowPending] = useState(false);

  const baseFollowing = followStatus?.following ?? false;
  const isFollowing = optimisticFollowing ?? baseFollowing;

  const handleToggleFollow = useCallback(async () => {
    if (!userId || followPending) return;
    setFollowPending(true);
    const wasFollowing = isFollowing;
    setOptimisticFollowing(!wasFollowing);
    try {
      await toggleFollow(userId);
      const freshStatus = await getFollowStatus(userId);
      setOptimisticFollowing(freshStatus.following);
      queryClient.setQueryData(QK_FOLLOW_STATUS(userId), freshStatus);
      toast.success(freshStatus.following ? "Mengikuti pengguna" : "Berhenti mengikuti");
    } catch (err) {
      setOptimisticFollowing(null);
      const message =
        err instanceof ApiError
          ? err.code === 0
            ? "Server tidak dapat dijangkau."
            : err.message
          : "Gagal mengubah status ikutan.";
      toast.error(message);
    } finally {
      setFollowPending(false);
    }
  }, [userId, isFollowing, followPending, queryClient]);

  const handleCopyLink = useCallback(async () => {
    if (typeof window === "undefined") return;
    const url = window.location.href;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(url);
      } else {
        const ta = document.createElement("textarea");
        ta.value = url;
        ta.style.position = "fixed";
        ta.style.opacity = "0";
        document.body.appendChild(ta);
        ta.select();
        document.execCommand("copy");
        document.body.removeChild(ta);
      }
      setCopied(true);
      toast.success("Link copied to clipboard");
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error("Couldn't copy the link — try copying from the address bar.");
    }
  }, []);

  const openShare = useCallback((url: string) => {
    if (typeof window === "undefined") return;
    window.open(
      url,
      "_blank",
      "noopener,noreferrer,width=620,height=540"
    );
  }, []);

  const shareChapterUrl = useCallback(() => {
    if (typeof window === "undefined") return "";
    return encodeURIComponent(window.location.href);
  }, []);

  const handleFacebook = useCallback(() => {
    openShare(
      `https://www.facebook.com/sharer/sharer.php?u=${shareChapterUrl()}`
    );
  }, [openShare, shareChapterUrl]);

  const handleInstagram = useCallback(() => {
    if (typeof window === "undefined") return;
    const url = window.location.href;
    navigator.clipboard?.writeText(url).catch(() => {});
    toast.success("Link copied — paste it into your Instagram story or bio");
  }, []);

  const handleTumblr = useCallback(() => {
    openShare(
      `https://www.tumblr.com/widgets/share/tool?canonicalUrl=${shareChapterUrl()}&posttype=link`
    );
  }, [openShare, shareChapterUrl]);

  const handleReddit = useCallback(() => {
    openShare(
      `https://www.reddit.com/submit?url=${shareChapterUrl()}&title=${encodeURIComponent(
        typeof document !== "undefined" ? document.title : ""
      )}`
    );
  }, [openShare, shareChapterUrl]);

  const authorBlockInner = (
    <>
      <Avatar className="h-16 w-16 ring-2 ring-orange-100 dark:ring-orange-500/20">
        {authorPicture && (
          <AvatarImage src={authorPicture} alt={displayName} />
        )}
        <AvatarFallback className="bg-orange-100 text-orange-700 dark:bg-orange-500/20 dark:text-orange-400 text-lg font-semibold">
          {initials}
        </AvatarFallback>
      </Avatar>
      <span className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 truncate max-w-full">
        {displayName}
      </span>
    </>
  );

  return (
    <aside
      className="hidden lg:flex flex-col gap-4 sticky top-20 self-start w-56 shrink-0"
      aria-label="Chapter sidebar"
    >
      {/* Author profile. */}
      <section className="flex flex-col items-center text-center gap-3 p-2">
        {authorProfileUrl ? (
          <a
            href={authorProfileUrl}
            className="flex flex-col items-center gap-3 min-w-0 w-full rounded-lg transition-opacity hover:opacity-80"
            aria-label={`Lihat profil ${displayName}`}
            title={`Lihat profil ${displayName}`}
          >
            {authorBlockInner}
          </a>
        ) : (
          <div className="flex flex-col items-center gap-3 min-w-0 w-full">
            {authorBlockInner}
          </div>
        )}

        {/* Follow button. */}
        {!isOwnProfile && (
          <Button
            size="sm"
            onClick={handleToggleFollow}
            disabled={followPending || !userId}
            className={cn(
              "w-auto inline-flex justify-center px-4 gap-1.5 transition-all",
              isFollowing
                ? "bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-200 dark:hover:bg-zinc-700 border border-zinc-200 dark:border-zinc-700"
                : "bg-orange-500 hover:bg-orange-600 text-white border-0"
            )}
          >
            {followPending ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : isFollowing ? (
              <UserCheck className="h-3.5 w-3.5" />
            ) : (
              <UserPlus className="h-3.5 w-3.5" />
            )}
            {isFollowing ? "Mengikuti" : "Ikuti"}
          </Button>
        )}
      </section>

      {/* Share section. */}
      <section className="flex flex-col items-center text-center gap-2 p-2">
        <div className="flex items-center gap-1.5 px-2 py-1">
          <Share2 className="h-3.5 w-3.5 text-zinc-400 dark:text-zinc-500" />
          <span className="text-[11px] uppercase tracking-wider font-semibold text-zinc-400 dark:text-zinc-500">
            Share
          </span>
        </div>

        {/* Icon column. */}
        <div className="flex flex-col items-center gap-1.5">
          {/* Copy Link */}
          <button
            type="button"
            onClick={handleCopyLink}
            className="flex items-center justify-center w-11 h-11 rounded-lg text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
            title={copied ? "Link copied!" : "Copy link"}
            aria-label="Copy link"
          >
            {copied ? (
              <Check className="h-7 w-7 text-emerald-500" />
            ) : (
              <img
                src="/icon/copy-link.png"
                alt="Copy link"
                className="h-7 w-7"
              />
            )}
          </button>

          {/* Instagram */}
          <button
            type="button"
            onClick={handleInstagram}
            className="flex items-center justify-center w-11 h-11 rounded-lg text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
            title="Share to Instagram"
            aria-label="Share to Instagram"
          >
            <img
              src="/icon/instagram.png"
              alt="Instagram"
              className="h-7 w-7"
            />
          </button>

          {/* Reddit */}
          <button
            type="button"
            onClick={handleReddit}
            className="flex items-center justify-center w-11 h-11 rounded-lg text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
            title="Share to Reddit"
            aria-label="Share to Reddit"
          >
            <img
              src="/icon/reddit.png"
              alt="Reddit"
              className="h-7 w-7"
            />
          </button>

          {/* Facebook */}
          <button
            type="button"
            onClick={handleFacebook}
            className="flex items-center justify-center w-11 h-11 rounded-lg text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
            title="Share to Facebook"
            aria-label="Share to Facebook"
          >
            <img
              src="/icon/facebook.png"
              alt="Facebook"
              className="h-7 w-7"
            />
          </button>

          {/* Tumblr */}
          <button
            type="button"
            onClick={handleTumblr}
            className="flex items-center justify-center w-11 h-11 rounded-lg text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
            title="Share to Tumblr"
            aria-label="Share to Tumblr"
          >
            <img
              src="/icon/tumblr.png"
              alt="Tumblr"
              className="h-7 w-7"
            />
          </button>
        </div>
      </section>
    </aside>
  );
}
