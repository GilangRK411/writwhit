"use client";

import { useQuery } from "@tanstack/react-query";
import { BookOpen, CheckCircle2, FileText } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { getContinueReading, QK_USER_CONTINUE } from "@/lib/api/users";
import { getFollowing } from "@/lib/api/follows";
import { buildChapterPath, buildUserPath } from "@/lib/router";
import { cn } from "@/lib/utils";
import type { ContinueReadingEntry, UserResponse } from "@/types/api";

// ─── HomeSidebar ───────────────────────────────────────────────────────────

interface HomeSidebarProps {
  user: UserResponse | null;
}

interface ReadingStats {
  inProgress: number;
  completed: number;
}

/** Reads the local reading-progress:* entries (written while reading chapters). */
function readLocalReadingStats(): ReadingStats {
  const stats: ReadingStats = { inProgress: 0, completed: 0 };
  try {
    for (let i = 0; i < window.localStorage.length; i++) {
      const key = window.localStorage.key(i);
      if (!key || !key.startsWith("reading-progress:")) continue;
      const raw = window.localStorage.getItem(key);
      if (!raw) continue;
      const parsed = JSON.parse(raw) as { progress?: unknown };
      const progress = typeof parsed.progress === "number" ? parsed.progress : 0;
      if (progress >= 100) stats.completed += 1;
      else if (progress > 0) stats.inProgress += 1;
    }
  } catch {
    // Corrupted entries are simply ignored.
  }
  return stats;
}

function MiniContinueRow({ entry }: { entry: ContinueReadingEntry }) {
  const href = buildChapterPath(entry.chapter_id);
  const isComplete = entry.completed || entry.progress >= 100;
  const progress = Math.max(0, Math.min(100, Math.round(entry.progress)));

  return (
    <a
      href={href}
      className="group flex items-center gap-2.5 rounded-lg p-1.5 transition-colors hover:bg-zinc-100 dark:hover:bg-zinc-800"
    >
      <span className="relative block aspect-[2/3] w-10 shrink-0 overflow-hidden rounded-md ring-1 ring-black/5">
        {entry.book_cover_url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={entry.book_cover_url}
            alt={entry.book_title}
            loading="lazy"
            className="h-full w-full object-cover"
          />
        ) : (
          <span className="flex h-full w-full items-center justify-center bg-zinc-100 text-zinc-300 dark:bg-zinc-800 dark:text-zinc-600">
            <FileText className="h-3.5 w-3.5" />
          </span>
        )}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-xs font-semibold text-zinc-800 dark:text-zinc-200">
          {entry.book_title}
        </span>
        <span className="mt-0.5 block text-[11px] text-zinc-400 dark:text-zinc-500">
          Ch. {entry.chapter_order} · {progress}%
        </span>
        <span className="mt-1 block h-1 w-full overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-800">
          <span
            className={cn(
              "block h-full rounded-full transition-[width] duration-300",
              isComplete ? "bg-emerald-500" : "bg-orange-500"
            )}
            style={{ width: `${progress}%` }}
          />
        </span>
      </span>
    </a>
  );
}

function MiniContinueSkeleton() {
  return (
    <div className="flex flex-col gap-1">
      {Array.from({ length: 3 }).map((_, i) => (
        <div key={i} className="flex items-center gap-2.5 p-1.5">
          <Skeleton className="aspect-[2/3] w-10 shrink-0 rounded-md" />
          <div className="flex flex-1 flex-col gap-1.5">
            <Skeleton className="h-3 w-4/5 rounded" />
            <Skeleton className="h-2.5 w-1/2 rounded" />
            <Skeleton className="h-1 w-full rounded-full" />
          </div>
        </div>
      ))}
    </div>
  );
}

function FollowingSkeleton() {
  return (
    <div className="flex flex-col gap-2">
      {Array.from({ length: 3 }).map((_, i) => (
        <div key={i} className="flex items-center gap-2 px-2 py-1.5">
          <Skeleton className="h-7 w-7 shrink-0 rounded-full" />
          <Skeleton className="h-3 w-20 rounded" />
        </div>
      ))}
    </div>
  );
}

function PanelTitle({ children }: { children: React.ReactNode }) {
  return (
    <h3 className="px-1.5 pb-2 text-[11px] font-semibold uppercase tracking-wider text-zinc-400 dark:text-zinc-500">
      {children}
    </h3>
  );
}

export function HomeSidebar({ user }: HomeSidebarProps) {
  const username = user?.username ?? "";

  // Shares the cache with the main ContinueReadingRow (same query key).
  const { data: continueData, isLoading: continueLoading } = useQuery({
    queryKey: QK_USER_CONTINUE,
    queryFn: getContinueReading,
    staleTime: 30_000,
    retry: 1,
    throwOnError: false,
  });

  const { data: followingData, isLoading: followingLoading } = useQuery({
    queryKey: ["following", username],
    queryFn: () => getFollowing(username),
    enabled: Boolean(username),
    retry: 1,
    throwOnError: false,
  });

  const { data: stats } = useQuery({
    queryKey: ["local-reading-stats"],
    queryFn: () => Promise.resolve(readLocalReadingStats()),
    staleTime: 0,
    retry: false,
  });

  const continueEntries = (continueData ?? []).slice(0, 3);
  const hasMoreContinue = (continueData ?? []).length > 3;
  const following = (followingData?.items ?? []).slice(0, 5);
  const hasStats = stats != null && (stats.inProgress > 0 || stats.completed > 0);

  return (
    <aside className="sticky top-20 hidden max-h-[calc(100vh-6rem)] flex-col gap-4 self-start overflow-y-auto pb-6 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden lg:flex">
      {/* ── Continue Reading (compact) ── */}
      <div className="rounded-xl border border-zinc-200 bg-white p-2 dark:border-zinc-800 dark:bg-zinc-900">
        <div className="flex items-center justify-between px-1.5">
          <PanelTitle>Continue Reading</PanelTitle>
          {hasMoreContinue && (
            <a
              href="#continue-reading"
              className="pb-2 text-[10px] font-semibold text-orange-500 transition-colors hover:text-orange-600"
            >
              See all
            </a>
          )}
        </div>
        {continueLoading ? (
          <MiniContinueSkeleton />
        ) : continueEntries.length === 0 ? (
          <p className="px-1.5 pb-1.5 text-xs text-zinc-400 dark:text-zinc-500">
            Nothing yet — stories you read will appear here.
          </p>
        ) : (
          <div className="flex flex-col gap-0.5">
            {continueEntries.map((entry) => (
              <MiniContinueRow
                key={`${entry.chapter_id}-${entry.book_id}`}
                entry={entry}
              />
            ))}
          </div>
        )}
      </div>

      {/* ── Reading Activity (local stats) ── */}
      {hasStats && (
        <div className="rounded-xl border border-zinc-200 bg-white p-3 dark:border-zinc-800 dark:bg-zinc-900">
          <PanelTitle>Reading Activity</PanelTitle>
          <div className="grid grid-cols-2 gap-2 pt-1">
            <div className="rounded-lg bg-zinc-50 p-2.5 text-center dark:bg-zinc-800/60">
              <BookOpen className="mx-auto h-4 w-4 text-orange-500" />
              <p className="mt-1 text-lg font-bold leading-none text-zinc-900 dark:text-zinc-50">
                {stats.inProgress}
              </p>
              <p className="mt-1 text-[10px] text-zinc-500 dark:text-zinc-400">in progress</p>
            </div>
            <div className="rounded-lg bg-zinc-50 p-2.5 text-center dark:bg-zinc-800/60">
              <CheckCircle2 className="mx-auto h-4 w-4 text-emerald-500" />
              <p className="mt-1 text-lg font-bold leading-none text-zinc-900 dark:text-zinc-50">
                {stats.completed}
              </p>
              <p className="mt-1 text-[10px] text-zinc-500 dark:text-zinc-400">finished</p>
            </div>
          </div>
        </div>
      )}

      {/* ── Following ── */}
      <div className="rounded-xl border border-zinc-200 bg-white p-2 dark:border-zinc-800 dark:bg-zinc-900">
        <PanelTitle>Following</PanelTitle>
        {followingLoading ? (
          <FollowingSkeleton />
        ) : following.length === 0 ? (
          <p className="px-1.5 pb-1.5 text-xs text-zinc-400 dark:text-zinc-500">
            You&apos;re not following anyone yet.
          </p>
        ) : (
          <div className="flex flex-col gap-0.5">
            {following.map((fu) => {
              const name = fu.display_name || fu.username;
              const initials = name.slice(0, 2).toUpperCase();
              return (
                <a
                  key={fu.id}
                  href={buildUserPath(fu.username)}
                  className="flex items-center gap-2 rounded-lg px-1.5 py-1.5 transition-colors hover:bg-zinc-100 dark:hover:bg-zinc-800"
                >
                  <Avatar className="h-7 w-7 shrink-0">
                    {fu.avatar_url && <AvatarImage src={fu.avatar_url} alt={name} />}
                    <AvatarFallback className="bg-orange-100 text-[10px] font-semibold text-orange-700 dark:bg-orange-500/20 dark:text-orange-400">
                      {initials}
                    </AvatarFallback>
                  </Avatar>
                  <span className="truncate text-xs text-zinc-700 dark:text-zinc-300">
                    {name}
                  </span>
                </a>
              );
            })}
          </div>
        )}
      </div>
    </aside>
  );
}
