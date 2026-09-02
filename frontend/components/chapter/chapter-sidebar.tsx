"use client";

import { useState, useCallback } from "react";
import { Check, UserPlus, Share2 } from "lucide-react";
import { toast } from "sonner";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { buildUserPath } from "@/lib/router";

interface ChapterSidebarProps {
  authorName?: string | null;
  authorUsername?: string | null;
}

export function ChapterSidebar({
  authorName,
  authorUsername,
}: ChapterSidebarProps) {
  const [copied, setCopied] = useState(false);

  const displayName = authorName || authorUsername || "Author";
  const initials = displayName.slice(0, 2).toUpperCase();

  const handleCopyLink = useCallback(async () => {
    if (typeof window === "undefined") return;
    const url = window.location.href;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(url);
      } else {
        // Legacy fallback for browsers without the async clipboard API.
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

  return (
    <aside
      className="hidden lg:flex flex-col gap-4 sticky top-20 self-start w-56 shrink-0"
      aria-label="Chapter sidebar"
    >
      {/* Author profile. */}
      <section className="flex flex-col items-center text-center gap-3 p-2">
        <a
          href={authorUsername ? buildUserPath(authorUsername) : "#"}
          className="rounded-full ring-2 ring-orange-100 dark:ring-orange-500/20 transition-shadow hover:ring-orange-300 dark:hover:ring-orange-500/40"
          aria-label={authorUsername ? `View ${displayName}'s profile` : undefined}
        >
          <Avatar className="h-16 w-16">
            <AvatarFallback className="bg-orange-100 text-orange-700 dark:bg-orange-500/20 dark:text-orange-400 text-lg font-semibold">
              {initials}
            </AvatarFallback>
          </Avatar>
        </a>
        <div className="flex flex-col items-center gap-0.5 min-w-0 w-full">
          {authorUsername ? (
            <a
              href={buildUserPath(authorUsername)}
              className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 hover:text-orange-600 dark:hover:text-orange-400 transition-colors truncate max-w-full"
            >
              {displayName}
            </a>
          ) : (
            <span className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 truncate max-w-full">
              {displayName}
            </span>
          )}
          {authorUsername && (
            <span className="text-xs text-zinc-500 dark:text-zinc-400 truncate max-w-full">
              @{authorUsername}
            </span>
          )}
        </div>
        {/* Follow button. */}
        <Button
          size="sm"
          variant="outline"
          className="w-auto inline-flex justify-center px-4 border-orange-200 dark:border-orange-900/50 text-orange-600 dark:text-orange-400 hover:bg-orange-50 dark:hover:bg-orange-500/10 hover:border-orange-300 dark:hover:border-orange-700"
          onClick={() =>
            toast.info("Follow is coming soon", {
              description: "We're still wiring up the follow backend.",
            })
          }
        >
          <UserPlus className="h-3.5 w-3.5" />
          Follow
        </Button>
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