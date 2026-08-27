"use client";

import Link from "next/link";
import { Heart, Star, BookOpen, CheckCircle2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import type { BookResponse } from "@/types/api";

function formatNumber(n?: number) {
  if (!n && n !== 0) return "0";
  if (n >= 1000) return `${(n / 1000).toFixed(1).replace(/\.0$/, "")}k`;
  return String(n);
}

function categoryList(book: BookResponse): string[] {
  if (!book.categories) return [];
  return book.categories.map((c) => (typeof c === "string" ? c : c.name));
}

function tagList(book: BookResponse): string[] {
  if (!book.tags) return [];
  return book.tags.map((t) => (typeof t === "string" ? t : t.name));
}

export function BookCard({ book }: { book: BookResponse }) {
  // Resolve cover styling — same logic as book-hero.tsx resolveCover().
  // 1. cover_gradient set → use as Tailwind gradient classes
  // 2. cover_url starts with "linear-gradient" → use as CSS background-image
  // 3. cover_url looks like a URL → use as url(...) background-image
  // 4. neither → default orange gradient fallback
  let coverClassName = "bg-gradient-to-br from-orange-400 to-rose-500";
  let coverStyle: React.CSSProperties = {};

  if (book.cover_gradient) {
    coverClassName = `bg-gradient-to-br ${book.cover_gradient}`;
  } else if (book.cover_url) {
    if (book.cover_url.startsWith("linear-gradient")) {
      coverClassName = "";
      coverStyle = { backgroundImage: book.cover_url };
    } else {
      // URL image
      coverClassName = "";
      coverStyle = {
        backgroundImage: `url(${book.cover_url})`,
        backgroundSize: "cover",
        backgroundPosition: "center",
      };
    }
  }

  const categories = categoryList(book);
  const tags = tagList(book).slice(0, 3);

  // Defensive: if book.id is missing (e.g. backend returned a book without an
  // id field), don't link to /books/undefined — link to # (no-op) + log warning.
  const bookHref = book.id ? `/books/${book.id}` : "#";
  if (!book.id) {
    console.warn("[BookCard] Book missing id field:", JSON.stringify(book.title || book));
  }

  return (
    <article className="group flex flex-col overflow-hidden rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 hover:shadow-xl hover:shadow-zinc-900/10 dark:hover:shadow-black/30 hover:border-orange-200 dark:hover:border-orange-900/50 hover:-translate-y-1 transition-all duration-300">
      {/* Cover — clicking anywhere on the cover or the title navigates to the book detail page */}
      <Link href={bookHref} className="block" aria-label={`Open ${book.title}`}>
        <div className="relative aspect-[3/4] w-full overflow-hidden">
          {/* Cover background — gradient or image URL */}
          <div
            className={`absolute inset-0 transition-transform duration-500 group-hover:scale-105 ${coverClassName}`}
            style={coverStyle}
          />
          {/* Gradient overlay for better text contrast */}
          <div
            aria-hidden
            className="absolute inset-0 bg-gradient-to-t from-black/60 via-black/20 to-transparent"
          />
          <div className="absolute inset-0 flex flex-col justify-between p-4">
            <div className="flex items-start justify-between">
              {book.is_completed && (
                <Badge className="bg-white/90 text-zinc-900 hover:bg-white/90 border-0 backdrop-blur-sm">
                  <CheckCircle2 className="h-3 w-3" />
                  Completed
                </Badge>
              )}
              {book.is_featured && !book.is_completed && (
                <Badge className="bg-white/90 text-orange-600 hover:bg-white/90 border-0 backdrop-blur-sm">
                  Featured
                </Badge>
              )}
            </div>
            <h3 className="text-white font-bold text-lg sm:text-xl leading-tight line-clamp-3 drop-shadow-md">
              {book.title}
            </h3>
          </div>
        </div>
      </Link>

      {/* Body */}
      <div className="flex flex-col gap-2 p-4 flex-1">
        <div className="flex items-center gap-1.5 text-xs text-zinc-500 dark:text-zinc-400">
          <span>by</span>
          <Link
            href={book.author_username ? `/users/${book.author_username}` : bookHref}
            className="font-medium text-zinc-700 dark:text-zinc-300 hover:text-orange-600 dark:hover:text-orange-500 transition-colors"
          >
            {book.author_name || book.author_username || "Unknown"}
          </Link>
        </div>

        {book.description && (
          <p className="text-sm text-zinc-600 dark:text-zinc-400 line-clamp-2 leading-relaxed">
            {book.description}
          </p>
        )}

        {categories.length > 0 && (
          <div className="flex flex-wrap gap-1 mt-1">
            {categories.slice(0, 2).map((c) => (
              <Badge key={c} variant="secondary" className="text-[10px] py-0 h-5 font-normal">
                {c}
              </Badge>
            ))}
          </div>
        )}

        {/* Stats */}
        <div className="mt-auto pt-3 border-t border-zinc-100 dark:border-zinc-800 flex items-center justify-between text-xs text-zinc-500 dark:text-zinc-400">
          <span className="inline-flex items-center gap-1">
            <Heart className="h-3.5 w-3.5" />
            {formatNumber(book.like_count)}
          </span>
          <span className="inline-flex items-center gap-1">
            <Star className="h-3.5 w-3.5 text-orange-500" />
            {book.rating_avg?.toFixed(1) ?? "—"}
            <span className="text-zinc-400">({formatNumber(book.rating_count)})</span>
          </span>
          <span className="inline-flex items-center gap-1">
            <BookOpen className="h-3.5 w-3.5" />
            {book.chapter_count ?? 0}
          </span>
        </div>

        {tags.length > 0 && (
          <div className="flex flex-wrap gap-1 mt-2">
            {tags.map((t) => (
              <span
                key={t}
                className="text-[10px] text-zinc-400 dark:text-zinc-500"
              >
                #{t}
              </span>
            ))}
          </div>
        )}
      </div>
    </article>
  );
}
