"use client";

import { useQuery } from "@tanstack/react-query";
import { Skeleton } from "@/components/ui/skeleton";
import { CoverCard } from "@/components/home/cover-card";
import { MetaCard } from "@/components/home/meta-card";
import type { BookResponse } from "@/types/api";

// ─── BookCarousel ──────────────────────────────────────────────────────────
type CardVariant = "cover" | "meta";

interface BookCarouselProps {
  title: string;
  subtitle?: string;
  queryFn: () => Promise<BookResponse[]>;
  queryKey: readonly (string | number)[];
  variant: CardVariant;
  enabled?: boolean;
}

function CardSkeleton({ variant }: { variant: CardVariant }) {
  const width = variant === "cover" ? "w-24 sm:w-28" : "w-20 sm:w-24";
  return (
    <div className={`shrink-0 ${width} flex flex-col gap-1`}>
      <Skeleton className="aspect-[2/3] rounded-md" />
      {variant === "meta" && (
        <>
          <Skeleton className="h-2.5 w-full rounded" />
          <Skeleton className="h-2.5 w-1/2 rounded" />
        </>
      )}
    </div>
  );
}

function SkeletonRow({ variant }: { variant: CardVariant }) {
  return (
    <div className="flex gap-2 overflow-hidden">
      {Array.from({ length: 8 }).map((_, i) => (
        <CardSkeleton key={i} variant={variant} />
      ))}
    </div>
  );
}

export function BookCarousel({
  title,
  subtitle,
  queryFn,
  queryKey,
  variant,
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

  if (isError) return null;
  const books = data ?? [];
  if (!isLoading && books.length === 0) return null;

  return (
    <section className="flex flex-col gap-1.5">
      {/* Subtitle (small, gray — curation context) */}
      {subtitle && (
        <p className="text-xs text-zinc-400 dark:text-zinc-500">{subtitle}</p>
      )}
      {/* Title (bold) */}
      <h2 className="text-base sm:text-lg font-bold text-zinc-950 dark:text-zinc-50">
        {title}
      </h2>
      {/* Horizontal scroll row — dense, hidden scrollbar, snap */}
      <div className="flex gap-2 overflow-x-auto pb-1 -mx-1 px-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden snap-x snap-mandatory">
        {isLoading ? (
          <SkeletonRow variant={variant} />
        ) : (
          books.map((book) =>
            variant === "cover" ? (
              <CoverCard key={book.id} book={book} />
            ) : (
              <MetaCard key={book.id} book={book} />
            )
          )
        )}
      </div>
    </section>
  );
}
