"use client";

import { Loader2, UserPlus, UserCheck, Settings, Pencil } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { ROUTES } from "@/lib/router";

type ProfileTab = "about" | "bookmark" | "following";

interface ProfileNavProps {
  activeTab: ProfileTab;
  onTabChange: (tab: ProfileTab) => void;
  isOwnProfile: boolean;
  isAuthenticated: boolean;
  isFollowing: boolean;
  followPending: boolean;
  onToggleFollow: () => void;
  onEditProfile?: () => void;
}

export function ProfileNav({
  activeTab,
  onTabChange,
  isOwnProfile,
  isAuthenticated,
  isFollowing,
  followPending,
  onToggleFollow,
  onEditProfile,
}: ProfileNavProps) {
  const tabs: { value: ProfileTab; label: string }[] = [
    { value: "about", label: "Perihal" },
    { value: "bookmark", label: "Bookmark" },
    { value: "following", label: "Mengikuti" },
  ];

  return (
    <div className="sticky top-16 z-30 bg-white/90 dark:bg-zinc-950/90 backdrop-blur-md border-b border-zinc-200 dark:border-zinc-800">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-12 gap-4">
          {/* Tabs (left) */}
          <div className="flex items-center gap-6">
            {tabs.map((tab) => (
              <button
                key={tab.value}
                type="button"
                onClick={() => onTabChange(tab.value)}
                className={cn(
                  "relative h-full flex items-center text-sm font-medium transition-colors",
                  activeTab === tab.value
                    ? "text-zinc-950 dark:text-zinc-50"
                    : "text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200"
                )}
              >
                {tab.label}
                {activeTab === tab.value && (
                  <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-orange-500 rounded-full" />
                )}
              </button>
            ))}
          </div>

          {/* Action buttons (right) */}
          <div className="flex items-center gap-2">
            {isOwnProfile ? (
              <>
                <Button
                  variant="outline"
                  size="sm"
                  className="gap-1.5 text-zinc-600 dark:text-zinc-300 border-zinc-200 dark:border-zinc-700 hover:border-orange-300 dark:hover:border-orange-700 hover:text-orange-600 dark:hover:text-orange-400"
                  onClick={onEditProfile}
                >
                  <Pencil className="h-4 w-4" />
                  <span className="hidden sm:inline">Edit Profil</span>
                </Button>
                {/* Settings button (icon-only) — links to the current user's Setting page */}
                <Button
                  asChild
                  variant="outline"
                  size="icon"
                  className="text-zinc-600 dark:text-zinc-300 border-zinc-200 dark:border-zinc-700 hover:border-orange-300 dark:hover:border-orange-700 hover:text-orange-600 dark:hover:text-orange-400"
                  aria-label="Pengaturan"
                  title="Pengaturan"
                >
                  <a href={ROUTES.SETTING}>
                    <Settings className="h-4 w-4" />
                  </a>
                </Button>
              </>
            ) : isAuthenticated ? (
              <Button
                size="sm"
                onClick={onToggleFollow}
                disabled={followPending}
                className={cn(
                  "gap-1.5 transition-all",
                  isFollowing
                    ? "bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-200 dark:hover:bg-zinc-700 border border-zinc-200 dark:border-zinc-700"
                    : "bg-orange-500 hover:bg-orange-600 text-white"
                )}
              >
                {followPending ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : isFollowing ? (
                  <UserCheck className="h-4 w-4" />
                ) : (
                  <UserPlus className="h-4 w-4" />
                )}
                <span className="hidden sm:inline">
                  {isFollowing ? "Mengikuti" : "Ikuti"}
                </span>
                <span className="sm:hidden">
                  {isFollowing ? "Mengikuti" : "Ikuti"}
                </span>
              </Button>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
}
