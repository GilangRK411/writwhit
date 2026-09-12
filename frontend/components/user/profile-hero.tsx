"use client";

import { motion } from "framer-motion";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import type { UserProfileResponse } from "@/lib/api/users";

interface ProfileHeroProps {
  user: UserProfileResponse | null;
}

export function ProfileHero({ user }: ProfileHeroProps) {
  const displayName = user?.display_name || user?.username || "User";
  const username = user?.username ?? "";
  const avatarUrl = user?.avatar_url ?? null;
  const coverUrl = user?.cover_url ?? null;
  const initials = displayName.slice(0, 2).toUpperCase();

  return (
    <section className="relative">
      {/* Cover image / solid white fallback */}
      <div className="relative h-48 sm:h-56 lg:h-64 w-full overflow-hidden bg-white dark:bg-zinc-950">
        {coverUrl ? (
          <img
            src={coverUrl}
            alt={`${displayName}'s cover`}
            className="w-full h-full object-cover"
          />
        ) : null}
      </div>

      {/* Avatar + name (overlap with cover) */}
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col items-center -mt-12 sm:-mt-14">
          <motion.div
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.3 }}
          >
            <Avatar className="h-24 w-24 sm:h-28 sm:w-28 ring-4 ring-white dark:ring-zinc-950 shadow-lg bg-white dark:bg-zinc-950">
              {avatarUrl && (
                <AvatarImage src={avatarUrl} alt={displayName} />
              )}
              <AvatarFallback className="bg-white dark:bg-zinc-950 text-orange-700 dark:text-orange-400 text-xl font-bold">
                {initials}
              </AvatarFallback>
            </Avatar>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3, delay: 0.1 }}
            className="mt-3 flex flex-col items-center gap-0.5"
          >
            <h1 className="text-xl sm:text-2xl font-bold text-zinc-950 dark:text-zinc-50">
              {displayName}
            </h1>
            <p className="text-sm text-zinc-500 dark:text-zinc-400">
              @{username}
            </p>
          </motion.div>
        </div>
      </div>
    </section>
  );
}
