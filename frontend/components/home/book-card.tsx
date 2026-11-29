"use client";

import { CheckCircle2, Eye, FileText, Star } from "lucide-react";
import { buildBookPath } from "@/lib/router";
import { cn } from "@/lib/utils";
import type { BookResponse } from "@/types/api";

// ─── BookCard ──────────────────────────────────────────────────────────────

export function formatCount(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1).replace(/\.0$/, "")}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1).replace(/\.0$/, "")}K`;
  return String(n);
}

export type ResolvedCover =
  | { kind: "image"; url: string }
  | { kind: "gradient"; className: string; style?: React.CSSProperties }
  | { kind: "none" };

/** Normalizes the book cover payload (url / css gradient / nothing). */
export function resolveCover(book: BookResponse): ResolvedCover {
  if (book.cover_url && !book.cover_url.startsWith("linear-gradient")) {
    return { kind: "image", url: book.cover_url };
  }
  if (book.cover_url) {
    // A raw CSS linear-gradient(...) string.
    return { kind: "gradient", className: "", style: { backgroundImage: book.cover_url } };
  }
  if (book.cover_gradient) {
    return { kind: "gradient", className: `bg-gradient-to-br ${book.cover_gradient}` };
  }
  return { kind: "none" };
}

export function BookCard({
  book,
  className,
}: {
  book: BookResponse;
  className?: string;
}) {
  const href = book.id ? buildBookPath(book.id) : "#";
  const cover = resolveCover(book);
  const author = book.author_name || book.author_username || null;
  const rating =
    typeof book.rating_avg === "number" && book.rating_avg > 0 ? book.rating_avg : null;
  const ratingCount = typeof book.rating_count === "number" ? book.rating_count : 0;
  const views = typeof book.view_count === "number" ? book.view_count : 0;
  const hasMeta = rating !== null || views > 0;

  return (
    <a
      href={href}
      className={cn(
        "group flex w-36 sm:w-40 shrink-0 snap-start flex-col gap-2 text-left",
        className
      )}
      aria-label={book.title}
    >
      {/* Cover — always 2:3, no exceptions */}
      <div
        className={cn(
          "relative aspect-[2/3] w-full overflow-hidden rounded-lg shadow-md ring-1 ring-black/5 transition-shadow duration-300 group-hover:shadow-lg",
          cover.kind === "gradient" && cover.className
        )}
        style={cover.kind === "gradient" ? cover.style : undefined}
      >
        {cover.kind === "image" ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={cover.url}
            alt={book.title}
            loading="lazy"
            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
          />
        ) : cover.kind === "none" ? (
          <div className="flex h-full w-full items-center justify-center bg-zinc-100 text-zinc-300 dark:bg-zinc-800 dark:text-zinc-600">
            <FileText className="h-8 w-8" />
          </div>
        ) : null}

        {/* Completed badge */}
        {book.is_completed && (
          <span className="absolute left-1.5 top-1.5 inline-flex items-center gap-1 rounded-full bg-emerald-500/95 px-1.5 py-0.5 text-[10px] font-semibold text-white backdrop-blur-sm">
            <CheckCircle2 className="h-3 w-3" />
            Complete
          </span>
        )}
      </div>

      {/* Metadata — the difference between a "wall of images" and discovery */}
      <div className="flex min-w-0 flex-col gap-0.5">
        <span className="truncate text-sm font-semibold leading-snug text-zinc-900 transition-colors group-hover:text-orange-600 dark:text-zinc-100 dark:group-hover:text-orange-400">
          {book.title}
        </span>
        {author && (
          <span className="truncate text-xs text-zinc-500 dark:text-zinc-400">by {author}</span>
        )}
        {hasMeta && (
          <span className="flex items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400">
            {rating !== null && (
              <span className="inline-flex items-center gap-0.5">
                <Star className="h-3 w-3 fill-amber-400 text-amber-400" />
                {rating.toFixed(1)}
                {ratingCount > 0 && (
                  <span className="text-zinc-400 dark:text-zinc-500">({formatCount(ratingCount)})</span>
                )}
              </span>
            )}
            {views > 0 && (
              <span className="inline-flex items-center gap-0.5">
                <Eye className="h-3 w-3" />
                {formatCount(views)}
              </span>
            )}
          </span>
        )}
      </div>
    </a>
  );
}
