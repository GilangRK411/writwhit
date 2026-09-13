"use client";

import { useRef } from "react";
import { motion } from "framer-motion";
import { Camera, ImagePlus } from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Input } from "@/components/ui/input";
import type { UserProfileResponse } from "@/lib/api/users";

interface ProfileHeroProps {
  user: UserProfileResponse | null;
  isEditing?: boolean;
  editDisplayName?: string;
  onEditDisplayNameChange?: (value: string) => void;
  avatarPreview?: string | null;
  coverPreview?: string | null;
  onAvatarSelect?: (file: File) => void;
  onCoverSelect?: (file: File) => void;
}

export function ProfileHero({
  user,
  isEditing = false,
  editDisplayName = "",
  onEditDisplayNameChange,
  avatarPreview,
  coverPreview,
  onAvatarSelect,
  onCoverSelect,
}: ProfileHeroProps) {
  const avatarInputRef = useRef<HTMLInputElement>(null);
  const coverInputRef = useRef<HTMLInputElement>(null);

  const displayName = user?.display_name || user?.username || "User";
  const username = user?.username ?? "";
  const avatarUrl = isEditing ? (avatarPreview ?? user?.avatar_url ?? null) : (user?.avatar_url ?? null);
  const coverUrl = isEditing ? (coverPreview ?? user?.cover_profile_url ?? null) : (user?.cover_profile_url ?? null);
  const initials = displayName.slice(0, 2).toUpperCase();

  return (
    <section className="relative">
      {/* Cover image / solid white fallback */}
      <div className="relative h-48 sm:h-56 lg:h-64 w-full overflow-hidden bg-white dark:bg-zinc-950 group">
        {coverUrl ? (
          <img
            src={coverUrl}
            alt={`${displayName}'s cover`}
            className="w-full h-full object-cover"
          />
        ) : null}

        {/* Cover edit button (hover overlay) */}
        {isEditing && (
          <button
            type="button"
            onClick={() => coverInputRef.current?.click()}
            className="absolute inset-0 flex items-center justify-center bg-black/30 hover:bg-black/40 transition-colors"
          >
            <div className="flex items-center gap-2 px-4 py-2 rounded-lg bg-white/90 dark:bg-zinc-900/90 text-zinc-800 dark:text-zinc-100 text-sm font-medium">
              <ImagePlus className="h-4 w-4" />
              Ganti Cover
            </div>
          </button>
        )}
        <input
          ref={coverInputRef}
          type="file"
          accept="image/*"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) onCoverSelect?.(file);
            e.target.value = "";
          }}
          className="hidden"
          aria-hidden
        />
      </div>

      {/* Avatar + name (overlap with cover) */}
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col items-center -mt-12 sm:-mt-14">
          <motion.div
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.3 }}
            className="relative"
          >
            <Avatar className="h-24 w-24 sm:h-28 sm:w-28 ring-4 ring-white dark:ring-zinc-950 shadow-lg bg-white dark:bg-zinc-950">
              {avatarUrl && (
                <AvatarImage src={avatarUrl} alt={displayName} />
              )}
              <AvatarFallback className="bg-white dark:bg-zinc-950 text-orange-700 dark:text-orange-400 text-xl font-bold">
                {initials}
              </AvatarFallback>
            </Avatar>

            {/* Avatar edit button (camera icon overlay) */}
            {isEditing && (
              <button
                type="button"
                onClick={() => avatarInputRef.current?.click()}
                className="absolute bottom-0 right-0 flex items-center justify-center h-8 w-8 rounded-full bg-orange-500 text-white shadow-md hover:bg-orange-600 transition-colors ring-2 ring-white dark:ring-zinc-950"
                title="Ganti foto profil"
                aria-label="Ganti foto profil"
              >
                <Camera className="h-4 w-4" />
              </button>
            )}
            <input
              ref={avatarInputRef}
              type="file"
              accept="image/*"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) onAvatarSelect?.(file);
                e.target.value = "";
              }}
              className="hidden"
              aria-hidden
            />
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3, delay: 0.1 }}
            className="mt-3 flex flex-col items-center gap-0.5 w-full max-w-md"
          >
            {isEditing ? (
              <Input
                type="text"
                value={editDisplayName}
                onChange={(e) => onEditDisplayNameChange?.(e.target.value.slice(0, 100))}
                placeholder="Display Name"
                className="text-xl sm:text-2xl font-bold text-center bg-transparent border-zinc-300 dark:border-zinc-700 focus:border-orange-400"
                maxLength={100}
              />
            ) : (
              <h1 className="text-xl sm:text-2xl font-bold text-zinc-950 dark:text-zinc-50">
                {displayName}
              </h1>
            )}
            <p className="text-sm text-zinc-500 dark:text-zinc-400">
              @{username}
            </p>
          </motion.div>
        </div>
      </div>
    </section>
  );
}
