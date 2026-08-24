"use client";

import { Heart, Star, BookOpen, Type, Users } from "lucide-react";
import type { BookResponse } from "@/types/api";

function formatNumber(n?: number) {
  if (!n && n !== 0) return "0";
  if (n >= 1000) return `${(n / 1000).toFixed(1).replace(/\.0$/, "")}k`;
  return String(n);
}

/**
 * Inline stats row for the book hero — likes / rating / chapters / words /
 * followers. Pure presentational component, no fetching.
 */
export function BookStats({ book }: { book: BookResponse }) {
  const stats = [
    { icon: Heart, label: "Likes", value: formatNumber(book.like_count) },
    {
      icon: Star,
      label: "Rating",
      value: book.rating_avg
        ? `${book.rating_avg.toFixed(1)} (${formatNumber(book.rating_count)})`
        : "—",
    },
    { icon: BookOpen, label: "Chapters", value: String(book.chapter_count ?? 0) },
    { icon: Type, label: "Words", value: formatNumber(book.word_count) },
    { icon: Users, label: "Followers", value: formatNumber(book.follower_count) },
  ];

  return (
    <div className="flex flex-wrap items-center gap-x-6 gap-y-3 text-sm text-zinc-600 dark:text-zinc-400">
      {stats.map(({ icon: Icon, label, value }) => (
        <div key={label} className="flex items-center gap-1.5">
          <Icon className="h-4 w-4 text-orange-500" />
          <span className="font-semibold text-zinc-900 dark:text-zinc-100">
            {value}
          </span>
          <span className="text-zinc-500 dark:text-zinc-400">{label}</span>
        </div>
      ))}
    </div>
  );
}
