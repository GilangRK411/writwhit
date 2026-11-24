"use client";

import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { FileText } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { buildBookPath } from "@/lib/router";
import { cn } from "@/lib/utils";
import type { BookResponse } from "@/types/api";

// ─── BentoGrid ────────────────────────────────────────────────────────────

interface BentoGridProps {
  title: string;
  subtitle?: string;
  queryFn: () => Promise<BookResponse[]>;
  queryKey: readonly (string | number)[];
  enabled?: boolean;
}

// ── Card role assignment ──
function getCardRole(index: number): "hero" | "tall" | "small" {
  if (index === 0) return "hero";
  if (index === 2) return "tall";
  return "small";
}

function BentoCard({ book, role }: { book: BookResponse; role: "hero" | "tall" | "small" }) {
  const href = book.id ? buildBookPath(book.id) : "#";

  let bgStyle: React.CSSProperties = {};
  let bgClass = "bg-gradient-to-br from-orange-400 to-rose-500";

  if (book.cover_gradient) {
    bgClass = `bg-gradient-to-br ${book.cover_gradient}`;
  } else if (book.cover_url) {
    if (book.cover_url.startsWith("linear-gradient")) {
      bgClass = "";
      bgStyle = { backgroundImage: book.cover_url };
    } else {
      bgClass = "";
      bgStyle = {
        backgroundImage: `url(${book.cover_url})`,
        backgroundSize: "cover",
        backgroundPosition: "center",
      };
    }
  }

  return (
    <a
      href={href}
      className={cn(
        "group relative rounded-lg overflow-hidden shadow-md block",
        role === "hero" && "col-span-2 row-span-2",
        role === "tall" && "sm:row-span-2"
      )}
      aria-label={book.title}
    >
      <div
        className={cn("absolute inset-0", bgClass)}
        style={bgStyle}
      >
        {book.cover_url && !book.cover_url.startsWith("linear-gradient") && !book.cover_gradient ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={book.cover_url}
            alt={book.title}
            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
            loading="lazy"
          />
        ) : null}
        {!book.cover_url && !book.cover_gradient && (
          <div className="w-full h-full flex items-center justify-center text-zinc-300 dark:text-zinc-600">
            <FileText className={cn(role === "hero" ? "h-10 w-10" : "h-6 w-6")} />
          </div>
        )}
      </div>
    </a>
  );
}

function BentoSkeleton() {
  return (
    <div className="grid grid-cols-2 sm:grid-cols-4 gap-1 auto-rows-[100px] sm:auto-rows-[110px]">
      {/* Hero skeleton */}
      <Skeleton className="col-span-2 row-span-2 rounded-lg" />
      {/* S1 */}
      <Skeleton className="rounded-lg" />
      {/* Tall skeleton (sm+ only visually, but we render it for consistent height) */}
      <Skeleton className="sm:row-span-2 rounded-lg" />
      {/* S2 */}
      <Skeleton className="rounded-lg" />
      {/* Row 3 */}
      <Skeleton className="rounded-lg" />
      <Skeleton className="rounded-lg" />
      <Skeleton className="rounded-lg" />
      <Skeleton className="rounded-lg" />
    </div>
  );
}

export function BentoGrid({
  title,
  subtitle,
  queryFn,
  queryKey,
  enabled = true,
}: BentoGridProps) {
  const { data, isLoading, isError } = useQuery({
    queryKey,
    queryFn,
    enabled,
    staleTime: 60_000,
    retry: 1,
    throwOnError: false,
  });

  // Silent skip on error or empty
  if (isError) return null;
  const books = data ?? [];
  if (!isLoading && books.length === 0) return null;

  return (
    <section className="flex flex-col gap-2">
      {subtitle && (
        <p className="text-sm text-zinc-500 dark:text-zinc-400">{subtitle}</p>
      )}
      <h2 className="text-lg sm:text-xl font-bold text-zinc-950 dark:text-zinc-50">
        {title}
      </h2>
      {isLoading ? (
        <BentoSkeleton />
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-1 auto-rows-[100px] sm:auto-rows-[110px]">
          {books.map((book, i) => (
            <BentoCard
              key={book.id}
              book={book}
              role={getCardRole(i)}
            />
          ))}
        </div>
      )}
    </section>
  );
}

// ─── LazyBentoGrid ─────────────────────────────────────────────────────────
interface LazyBentoGridProps extends BentoGridProps {}

export function LazyBentoGrid(props: LazyBentoGridProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [inView, setInView] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setInView(true);
          observer.disconnect();
        }
      },
      { rootMargin: "200px" }
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <div ref={ref}>
      <BentoGrid {...props} enabled={inView} />
    </div>
  );
}
