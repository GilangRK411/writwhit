"use client";

import { useState, useCallback } from "react";
import {
  Facebook,
  Instagram,
  Link2,
  Check,
  UserPlus,
  Share2,
} from "lucide-react";
import { toast } from "sonner";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { buildUserPath } from "@/lib/router";

function TumblrIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
      className={className}
    >
      <path d="M14.563 2c.183 1.395.74 2.43 1.672 3.106.93.676 2.16 1.014 3.687 1.014v3.094c-1.022 0-1.96-.166-2.812-.5-.32-.122-.66-.27-1.02-.443v6.5c0 1.78-.514 3.13-1.54 4.06-1.027.93-2.32 1.395-3.88 1.395-1.62 0-2.95-.5-3.99-1.5-1.04-1-1.56-2.29-1.56-3.86 0-1.62.55-2.92 1.65-3.9 1.1-.98 2.55-1.47 4.35-1.47.46 0 .9.04 1.32.11v3.34c-.42-.146-.86-.22-1.32-.22-.83 0-1.51.25-2.04.74-.53.49-.79 1.13-.79 1.92 0 .78.25 1.4.74 1.87.49.46 1.15.69 1.97.69.83 0 1.5-.29 2.02-.86.52-.58.78-1.36.78-2.35V2h2.59z" />
    </svg>
  );
}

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
        {/* Follow button — intentionally a no-op placeholder. The follow
            backend lands in a later phase; the button keeps its primary
            styling so the sidebar has a clear focal action.
            Compact: `w-auto` + `inline-flex` so it hugs its content (icon +
            label) instead of stretching full-width — proportionate to its
            content, not oversized. Centered via the parent's `items-center`. */}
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

      {/* ── Share section ── borderless to match the author card above ── */}
      <section className="flex flex-col gap-1 p-2">
        <div className="flex items-center gap-1.5 px-2 py-1.5">
          <Share2 className="h-3.5 w-3.5 text-zinc-400 dark:text-zinc-500" />
          <span className="text-[11px] uppercase tracking-wider font-semibold text-zinc-400 dark:text-zinc-500">
            Share
          </span>
        </div>

        {/* Copy Link — primary action, gives immediate toast feedback */}
        <button
          type="button"
          onClick={handleCopyLink}
          className="flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-sm text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors text-left w-full"
        >
          {copied ? (
            <Check className="h-4 w-4 text-emerald-500 shrink-0" />
          ) : (
            <Link2 className="h-4 w-4 text-zinc-400 dark:text-zinc-500 shrink-0" />
          )}
          {copied ? "Link copied" : "Copy Link"}
        </button>

        {/* Facebook */}
        <button
          type="button"
          onClick={handleFacebook}
          className="flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-sm text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors text-left w-full"
        >
          <Facebook className="h-4 w-4 text-[#1877F2] dark:text-blue-400 shrink-0" />
          Facebook
        </button>

        {/* Instagram — no native share URL; copies link + actionable toast */}
        <button
          type="button"
          onClick={handleInstagram}
          className="flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-sm text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors text-left w-full"
        >
          <Instagram className="h-4 w-4 text-[#E4405F] dark:text-pink-400 shrink-0" />
          Instagram
        </button>

        {/* Tumblr — inline SVG (no lucide icon) */}
        <button
          type="button"
          onClick={handleTumblr}
          className="flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-sm text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors text-left w-full"
        >
          <TumblrIcon className="h-4 w-4 text-[#36465D] dark:text-sky-300 shrink-0" />
          Tumblr
        </button>
      </section>
    </aside>
  );
}
