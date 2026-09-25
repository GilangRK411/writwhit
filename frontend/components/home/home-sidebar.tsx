"use client";

import { useQuery } from "@tanstack/react-query";
import { Skeleton } from "@/components/ui/skeleton";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { PenSquare, Bookmark, User as UserIcon, Settings, MessageCircle } from "lucide-react";
import { ROUTES, buildUserPath } from "@/lib/router";
import { getFollowing } from "@/lib/api/follows";
import type { UserResponse } from "@/types/api";

// ─── HomeSidebar ───────────────────────────────────────────────────────────
interface HomeSidebarProps {
  user: UserResponse | null;
}

function QuickActionRow({
  href,
  icon: Icon,
  label,
}: {
  href: string;
  icon: typeof PenSquare;
  label: string;
}) {
  return (
    <a
      href={href}
      className="flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
    >
      <Icon className="h-4 w-4 text-zinc-400 dark:text-zinc-500 shrink-0" />
      <span className="truncate">{label}</span>
    </a>
  );
}

function FollowingSkeleton() {
  return (
    <div className="flex flex-col gap-2">
      {Array.from({ length: 3 }).map((_, i) => (
        <div key={i} className="flex items-center gap-2 px-3 py-1.5">
          <Skeleton className="h-8 w-8 rounded-full shrink-0" />
          <Skeleton className="h-3 w-20 rounded" />
        </div>
      ))}
    </div>
  );
}

export function HomeSidebar({ user }: HomeSidebarProps) {
  const username = user?.username ?? "";
  const { data: followingData, isLoading: followingLoading } = useQuery({
    queryKey: ["following", username],
    queryFn: () => getFollowing(username),
    enabled: Boolean(username),
    retry: 1,
    throwOnError: false,
  });

  const following = (followingData?.items ?? []).slice(0, 5);

  return (
    <aside className="hidden xl:block fixed right-6 top-20 w-52 z-30">
      <div className="flex flex-col gap-4">
        {/* ── Reading Stats (placeholder — left empty per user request) ── */}
        {/* TODO: populate when backend provides a stats endpoint */}

        {/* ── Quick Actions ── */}
        <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-2">
          <h3 className="text-[11px] font-semibold tracking-wider uppercase text-zinc-400 dark:text-zinc-500 px-2 py-1.5">
            Quick Actions
          </h3>
          <div className="flex flex-col gap-0.5">
            <QuickActionRow
              href={ROUTES.CREATE_BOOK}
              icon={PenSquare}
              label="Create Book"
            />
            <QuickActionRow
              href={user?.username ? buildUserPath(user.username) : "/"}
              icon={Bookmark}
              label="Bookmarks"
            />
            <QuickActionRow
              href={user?.username ? buildUserPath(user.username) : "/"}
              icon={UserIcon}
              label="Profile"
            />
            <QuickActionRow href={ROUTES.CHAT} icon={MessageCircle} label="Chat" />
            <QuickActionRow href={ROUTES.SETTING} icon={Settings} label="Settings" />
          </div>
        </div>

        {/* ── Following ── */}
        <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-2">
          <div className="flex items-center justify-between px-2 py-1.5">
            <h3 className="text-[11px] font-semibold tracking-wider uppercase text-zinc-400 dark:text-zinc-500">
              Following
            </h3>
            {following.length > 0 && (
              <a
                href={user?.username ? buildUserPath(user.username) : "/"}
                className="text-[10px] text-orange-500 hover:text-orange-600 transition-colors"
              >
                See all
              </a>
            )}
          </div>
          {followingLoading ? (
            <FollowingSkeleton />
          ) : following.length === 0 ? (
            <p className="px-3 py-3 text-xs text-zinc-400 dark:text-zinc-500 text-center">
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
                    className="flex items-center gap-2 px-2 py-1.5 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
                  >
                    <Avatar className="h-7 w-7 shrink-0">
                      {fu.avatar_url && (
                        <AvatarImage src={fu.avatar_url} alt={name} />
                      )}
                      <AvatarFallback className="bg-orange-100 dark:bg-orange-500/20 text-orange-700 dark:text-orange-400 text-[10px] font-semibold">
                        {initials}
                      </AvatarFallback>
                    </Avatar>
                    <span className="text-xs text-zinc-700 dark:text-zinc-300 truncate">
                      {name}
                    </span>
                  </a>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </aside>
  );
}
