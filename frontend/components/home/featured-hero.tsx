"use client";

import { useQuery } from "@tanstack/react-query";
import { ArrowRight, BookOpen, Eye, FileText, Flame, Star } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { BookCard, formatCount, resolveCover } from "@/components/home/book-card";
import { buildBookPath, buildUserPath } from "@/lib/router";
import { cn } from "@/lib/utils";
import type { BookResponse } from "@/types/api";

// ─── FeaturedHero ──────────────────────────────────────────────────────────
// Spotlight section: one featured book (cover left, context right) followed by
// a uniform row of the remaining books. Replaces the old mixed-size bento grid
// that fought against the 2:3 book cover ratio.

interface FeaturedHeroProps {
  title: string;
  subtitle?: string;
  queryFn: () => Promise<BookResponse[]>;
  queryKey: readonly (string | number)[];
  enabled?: boolean;
}

function FeaturedSkeleton() {
  return (
    <div className="rounded-2xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900 sm:p-6">
      <div className="flex gap-5">
        <Skeleton className="aspect-[2/3] w-28 shrink-0 rounded-xl sm:w-40" />
        <div className="flex flex-1 flex-col gap-3 py-1">
          <Skeleton className="h-4 w-24 rounded" />
          <Skeleton className="h-7 w-3/4 rounded" />
          <Skeleton className="h-4 w-1/3 rounded" />
          <Skeleton className="h-4 w-full rounded" />
          <Skeleton className="h-4 w-2/3 rounded" />
          <div className="mt-3 flex gap-2">
            <Skeleton className="h-9 w-28 rounded-lg" />
            <Skeleton className="h-9 w-28 rounded-lg" />
          </div>
        </div>
      </div>
    </div>
  );
}

function FeaturedBook({ book }: { book: BookResponse }) {
  const href = book.id ? buildBookPath(book.id) : "#";
  const cover = resolveCover(book);
  const authorName = book.author_name || book.author_username || null;
  const authorHref = book.author_username ? buildUserPath(book.author_username) : null;
  const rating =
    typeof book.rating_avg === "number" && book.rating_avg > 0 ? book.rating_avg : null;
  const views = typeof book.view_count === "number" ? book.view_count : 0;
  const chapters = typeof book.chapter_count === "number" ? book.chapter_count : null;

  return (
    <article className="overflow-hidden rounded-2xl border border-zinc-200 bg-gradient-to-br from-orange-50 via-white to-white dark:border-zinc-800 dark:from-orange-500/10 dark:via-zinc-950 dark:to-zinc-950">
      <div className="flex gap-4 p-4 sm:gap-6 sm:p-6">
        {/* Cover */}
        <a
          href={href}
          className="group relative block aspect-[2/3] w-28 shrink-0 overflow-hidden rounded-xl shadow-lg ring-1 ring-black/10 sm:w-40"
          aria-label={book.title}
        >
          {cover.kind === "image" ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={cover.url}
              alt={book.title}
              className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
            />
          ) : cover.kind === "gradient" ? (
            <div className={cn("h-full w-full", cover.className)} style={cover.style} />
          ) : (
            <div className="flex h-full w-full items-center justify-center bg-zinc-100 text-zinc-300 dark:bg-zinc-800 dark:text-zinc-600">
              <FileText className="h-10 w-10" />
            </div>
          )}
        </a>

        {/* Context */}
        <div className="flex min-w-0 flex-1 flex-col">
          <span className="inline-flex items-center gap-1 text-xs font-semibold uppercase tracking-wider text-orange-600 dark:text-orange-400">
            <Flame className="h-3.5 w-3.5" />
            Story spotlight
          </span>

          <a href={href} className="mt-1.5">
            <h3 className="line-clamp-2 text-xl font-bold leading-tight text-zinc-950 transition-colors hover:text-orange-600 dark:text-zinc-50 dark:hover:text-orange-400 sm:text-2xl">
              {book.title}
            </h3>
          </a>

          {authorName && (
            <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">
              by{" "}
              {authorHref ? (
                <a
                  href={authorHref}
                  className="font-medium text-zinc-700 hover:text-orange-600 dark:text-zinc-300 dark:hover:text-orange-400"
                >
                  {authorName}
                </a>
              ) : (
                <span className="font-medium text-zinc-700 dark:text-zinc-300">{authorName}</span>
              )}
            </p>
          )}

          {(rating !== null || views > 0 || chapters !== null) && (
            <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-zinc-500 dark:text-zinc-400">
              {rating !== null && (
                <span className="inline-flex items-center gap-1 font-medium">
                  <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                  {rating.toFixed(1)}
                </span>
              )}
              {views > 0 && (
                <span className="inline-flex items-center gap-1">
                  <Eye className="h-3.5 w-3.5" />
                  {formatCount(views)} reads
                </span>
              )}
              {chapters !== null && chapters > 0 && (
                <span className="inline-flex items-center gap-1">
                  <BookOpen className="h-3.5 w-3.5" />
                  {formatCount(chapters)} chapters
                </span>
              )}
            </div>
          )}

          {book.description && (
            <p className="mt-2 line-clamp-2 text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
              {book.description}
            </p>
          )}

          <div className="mt-auto flex flex-wrap items-center gap-2 pt-4">
            <Button
              asChild
              className="bg-orange-500 text-white shadow-sm hover:bg-orange-600"
            >
              <a href={href}>
                <BookOpen className="mr-1.5 h-4 w-4" />
                Read now
              </a>
            </Button>
            <Button asChild variant="ghost" className="text-zinc-600 dark:text-zinc-300">
              <a href={href}>
                See details
                <ArrowRight className="ml-1.5 h-4 w-4" />
              </a>
            </Button>
          </div>
        </div>
      </div>
    </article>
  );
}

export function FeaturedHero({
  title,
  subtitle,
  queryFn,
  queryKey,
  enabled = true,
}: FeaturedHeroProps) {
  const { data, isLoading, isError } = useQuery({
    queryKey,
    queryFn,
    enabled,
    staleTime: 60_000,
    retry: 1,
    throwOnError: false,
  });

  // Silent skip on error or empty — a section that renders nothing is better
  // than a section that renders broken.
  if (isError) return null;
  const books = data ?? [];
  if (!isLoading && books.length === 0) return null;

  return (
    <section className="flex flex-col gap-3">
      {subtitle && (
        <p className="text-sm text-zinc-500 dark:text-zinc-400">{subtitle}</p>
      )}
      <h2 className="text-lg font-bold text-zinc-950 dark:text-zinc-50 sm:text-xl">
        {title}
      </h2>
      {isLoading ? (
        <FeaturedSkeleton />
      ) : (
        <>
          <FeaturedBook book={books[0]} />
          {books.length > 1 && (
            <div className="-mx-1 flex snap-x gap-4 overflow-x-auto px-1 pb-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              {books.slice(1).map((book) => (
                <BookCard key={book.id} book={book} />
              ))}
            </div>
          )}
        </>
      )}
    </section>
  );
}
