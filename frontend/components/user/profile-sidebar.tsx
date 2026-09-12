"use client";

import { useState, useCallback } from "react";
import { Check, Share2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import type { UserProfileResponse } from "@/lib/api/users";

interface ProfileSidebarProps {
  user: UserProfileResponse | null;
  isOwnProfile: boolean;
}

function formatDate(iso?: string): string | null {
  if (!iso) return null;
  try {
    const date = new Date(iso);
    return date.toLocaleDateString("id-ID", {
      year: "numeric",
      month: "long",
      day: "numeric",
    });
  } catch {
    return null;
  }
}

export function ProfileSidebar({ user, isOwnProfile }: ProfileSidebarProps) {
  const [copied, setCopied] = useState(false);
  const joinDate = formatDate(user?.created_at);
  const bio = user?.bio?.trim();

  const handleCopyLink = useCallback(async () => {
    if (typeof window === "undefined") return;
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      toast.success("Link profil disalin");
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error("Gagal menyalin link");
    }
  }, []);

  const shareUrl = typeof window !== "undefined" ? encodeURIComponent(window.location.href) : "";
  const shareText = encodeURIComponent(`Lihat profil ${user?.display_name || user?.username} di WritWhit`);

  return (
    <aside className="flex flex-col gap-4">
      {/* Bio / Description */}
      <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4 shadow-sm">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-400 dark:text-zinc-500 mb-2">
          Perihal
        </h3>
        {bio ? (
          <p className="text-sm text-zinc-700 dark:text-zinc-300 leading-relaxed whitespace-pre-line">
            {bio}
          </p>
        ) : isOwnProfile ? (
          <div className="flex flex-col gap-2">
            <p className="text-xs text-zinc-400 dark:text-zinc-500">
              Bantu pengguna lain mengenal dirimu
            </p>
            <Button
              size="sm"
              className="bg-orange-500 hover:bg-orange-600 text-white w-full"
              disabled
              title="Coming soon"
            >
              Tambahkan deskripsi
            </Button>
          </div>
        ) : (
          <p className="text-sm text-zinc-400 dark:text-zinc-500 italic">
            Belum ada deskripsi
          </p>
        )}
      </div>

      {/* Join date */}
      {joinDate && (
        <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4 shadow-sm">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-400 dark:text-zinc-500 mb-1">
            Bergabung
          </h3>
          <p className="text-sm font-medium text-zinc-700 dark:text-zinc-300">
            {joinDate}
          </p>
        </div>
      )}

      {/* Share profile */}
      <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4 shadow-sm">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-400 dark:text-zinc-500 mb-3">
          Bagikan Profil
        </h3>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleCopyLink}
            className="flex items-center justify-center w-9 h-9 rounded-full text-zinc-500 hover:text-orange-600 hover:bg-orange-50 dark:hover:bg-orange-500/10 transition-colors"
            title="Salin link"
            aria-label="Salin link"
          >
            {copied ? (
              <Check className="h-4 w-4 text-emerald-500" />
            ) : (
              <Share2 className="h-4 w-4" />
            )}
          </button>
          <a
            href={`https://www.facebook.com/sharer/sharer.php?u=${shareUrl}`}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center justify-center w-9 h-9 rounded-full text-zinc-500 hover:text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-500/10 transition-colors"
            title="Bagikan ke Facebook"
            aria-label="Bagikan ke Facebook"
          >
            <img src="/icon/facebook.png" alt="Facebook" className="h-4 w-4" />
          </a>
          <a
            href={`https://www.reddit.com/submit?url=${shareUrl}&title=${shareText}`}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center justify-center w-9 h-9 rounded-full text-zinc-500 hover:text-orange-500 hover:bg-orange-50 dark:hover:bg-orange-500/10 transition-colors"
            title="Bagikan ke Reddit"
            aria-label="Bagikan ke Reddit"
          >
            <img src="/icon/reddit.png" alt="Reddit" className="h-4 w-4" />
          </a>
          <a
            href={`https://www.tumblr.com/widgets/share/tool?canonicalUrl=${shareUrl}&posttype=link`}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center justify-center w-9 h-9 rounded-full text-zinc-500 hover:text-zinc-700 dark:hover:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
            title="Bagikan ke Tumblr"
            aria-label="Bagikan ke Tumblr"
          >
            <img src="/icon/tumblr.png" alt="Tumblr" className="h-4 w-4" />
          </a>
        </div>
      </div>
    </aside>
  );
}
