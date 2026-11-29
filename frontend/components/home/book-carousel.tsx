"use client";

import { useQuery } from "@tanstack/react-query";
import { Skeleton } from "@/components/ui/skeleton";
import { BookCard } from "@/components/home/book-card";
import type { BookResponse } from "@/types/api";

// ─── BookCarousel ──────────────────────────────────────────────────────────

interface BookCarouselProps {
  title: string;
  subtitle?: string;
  queryFn: () => Promise<BookResponse[]>;
  queryKey: readonly (string | number)[];
  enabled?: boolean;
}

function CardSkeleton() {
  return (
    <div className="flex w-36 shrink-0 flex-col gap-2 sm:w-40">
      <Skeleton className="aspect-[2/3] w-full rounded-lg" />
      <Skeleton className="h-4 w-4/5 rounded" />
      <Skeleton className="h-3 w-1/2 rounded" />
    </div>
  );
}

function SkeletonRow() {
  return (
    <div className="flex gap-4 overflow-hidden">
      {Array.from({ length: 6 }).map((_, i) => (
        <CardSkeleton key={i} />
      ))}
    </div>
  );
}

export function BookCarousel({
  title,
  subtitle,
  queryFn,
  queryKey,
  enabled = true,
}: BookCarouselProps) {
  const { data, isLoading, isError } = useQuery({
    queryKey,
    queryFn,
    enabled,
    staleTime: 60_000,
    retry: 1,
    throwOnError: false,
  });

  // Silent skip only on error / truly empty content.
  if (isError) return null;
  const books = data ?? [];
  if (!isLoading && books.length === 0) return null;

  return (
    <section className="flex flex-col gap-3">
      {/* Eyebrow (curation context) + title */}
      {subtitle && (
        <p className="text-sm text-zinc-500 dark:text-zinc-400">{subtitle}</p>
      )}
      <h2 className="text-lg font-bold text-zinc-950 dark:text-zinc-50 sm:text-xl">
        {title}
      </h2>

      {/* Horizontal scroll shelf — hidden scrollbar, snap */}
      <div className="-mx-1 flex snap-x gap-4 overflow-x-auto px-1 pb-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {isLoading ? (
          <SkeletonRow />
        ) : (
          books.map((book) => <BookCard key={book.id} book={book} />)
        )}
      </div>
    </section>
  );
}
