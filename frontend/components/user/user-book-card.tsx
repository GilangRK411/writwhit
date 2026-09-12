"use client";

import { motion } from "framer-motion";
import { Eye, Star, FileText } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import type { BookResponse } from "@/types/api";
import { buildBookPath } from "@/lib/router";

interface UserBookCardProps {
  book: BookResponse;
  index?: number;
}

function formatCount(n: number | undefined | null): string {
  if (n == null) return "0";
  if (n >= 1000) return (n / 1000).toFixed(1).replace(/\.0$/, "") + "K";
  return String(n);
}

export function UserBookCard({ book, index = 0 }: UserBookCardProps) {
  const cover = book.cover_url;
  const categories = Array.isArray(book.categories)
    ? book.categories.map((c) => (typeof c === "string" ? c : c.name)).filter(Boolean)
    : [];
  const status = book.is_completed ? "Selesai" : "Berjalan";
  const statusColor = book.is_completed
    ? "text-teal-600 dark:text-teal-400"
    : "text-orange-600 dark:text-orange-400";

  return (
    <motion.a
      href={buildBookPath(book.id)}
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3, delay: Math.min(index * 0.05, 0.3) }}
      className="flex items-start gap-4 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4 shadow-sm hover:shadow-md hover:border-zinc-300 dark:hover:border-zinc-700 transition-all group"
    >
      {/* Cover thumbnail */}
      <div className="w-16 h-24 sm:w-20 sm:h-28 rounded-md overflow-hidden border border-zinc-200 dark:border-zinc-800 shrink-0 bg-zinc-100 dark:bg-zinc-800">
        {cover ? (
          <img
            src={cover}
            alt={book.title}
            className="w-full h-full object-cover group-hover:scale-105 transition-transform"
          />
        ) : (
          <div className="w-full h-full flex items-center justify-center text-zinc-300 dark:text-zinc-600">
            <FileText className="h-6 w-6" />
          </div>
        )}
      </div>

      {/* Details */}
      <div className="flex-1 min-w-0 flex flex-col gap-1.5">
        <h3 className="font-semibold text-zinc-950 dark:text-zinc-50 line-clamp-1 group-hover:text-orange-600 dark:group-hover:text-orange-400 transition-colors">
          {book.title}
        </h3>

        {/* Metrics */}
        <div className="flex items-center gap-3 text-xs text-zinc-400 dark:text-zinc-500">
          <span className="flex items-center gap-1">
            <Eye className="h-3 w-3" />
            {formatCount(book.view_count)}
          </span>
          <span className="flex items-center gap-1">
            <Star className="h-3 w-3" />
            {formatCount(book.rating_count)}
          </span>
          <span className="flex items-center gap-1">
            <FileText className="h-3 w-3" />
            {formatCount(book.chapter_count)}
          </span>
        </div>

        {/* Description */}
        {book.description && (
          <p className="text-sm text-zinc-500 dark:text-zinc-400 line-clamp-2 leading-relaxed">
            {book.description}
          </p>
        )}

        {/* Tags */}
        {categories.length > 0 && (
          <div className="flex flex-wrap gap-1 mt-0.5">
            {categories.slice(0, 3).map((cat) => (
              <Badge
                key={cat}
                variant="secondary"
                className="bg-zinc-100 dark:bg-zinc-800 text-zinc-500 dark:text-zinc-400 font-normal text-[10px] py-0 h-5"
              >
                {cat}
              </Badge>
            ))}
          </div>
        )}

        {/* Status */}
        <span className={`text-[10px] font-semibold uppercase tracking-wider ${statusColor} mt-0.5`}>
          {status}
        </span>
      </div>
    </motion.a>
  );
}
