"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { motion } from "framer-motion";
import { AlertCircle, ArrowLeft, BookOpen, Loader2 } from "lucide-react";
import { Navbar } from "@/components/layouts/navbar";
import { BookHero } from "@/components/book/book-hero";
import { ChapterList } from "@/components/book/chapter-list";
import { getBook } from "@/lib/api/books";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { ApiError } from "@/types/api";

function BookDetailSkeleton() {
  return (
    <>
      {/* Hero skeleton */}
      <section className="border-b border-zinc-200 dark:border-zinc-800 bg-gradient-to-b from-zinc-50 to-white dark:from-zinc-900 dark:to-zinc-950">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12 lg:py-16">
          <div className="flex flex-col sm:flex-row gap-6 sm:gap-8 lg:gap-12">
            <Skeleton className="shrink-0 mx-auto sm:mx-0 w-48 sm:w-56 lg:w-60 aspect-[3/4] rounded-xl" />
            <div className="flex-1 flex flex-col gap-4">
              <div className="flex gap-1.5">
                <Skeleton className="h-5 w-20 rounded-full" />
                <Skeleton className="h-5 w-20 rounded-full" />
              </div>
              <Skeleton className="h-12 sm:h-14 w-3/4" />
              <div className="flex items-center gap-3">
                <Skeleton className="h-10 w-10 rounded-full" />
                <div className="flex flex-col gap-1">
                  <Skeleton className="h-3 w-6" />
                  <Skeleton className="h-4 w-32" />
                </div>
              </div>
              <div className="flex flex-wrap gap-x-6 gap-y-3">
                {Array.from({ length: 5 }).map((_, i) => (
                  <Skeleton key={i} className="h-4 w-16" />
                ))}
              </div>
              <Skeleton className="h-4 w-full" />
              <Skeleton className="h-4 w-5/6" />
              <Skeleton className="h-4 w-2/3" />
              <div className="flex gap-3 pt-2">
                <Skeleton className="h-10 w-28" />
                <Skeleton className="h-10 w-28" />
                <Skeleton className="h-10 w-20" />
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Chapters skeleton */}
      <section className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16">
        <Skeleton className="h-8 w-56 mb-6" />
        <div className="flex flex-col gap-1">
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="flex items-center gap-4 p-4">
              <Skeleton className="w-12 h-12 rounded-md" />
              <div className="flex-1 flex flex-col gap-2">
                <Skeleton className="h-4 w-2/3" />
                <Skeleton className="h-3 w-1/3" />
              </div>
              <Skeleton className="w-12 h-10" />
            </div>
          ))}
        </div>
      </section>
    </>
  );
}

function BookDetailError({
  error,
  onRetry,
}: {
  error: unknown;
  onRetry: () => void;
}) {
  const apiError = error instanceof ApiError ? error : null;
  const notFound =
    (apiError && (apiError.code === 404 || apiError.status === 404)) || false;
  const backendDown = (apiError && apiError.code === 0) || false;

  const title = notFound
    ? "Book not found"
    : backendDown
    ? "Backend not reachable"
    : "Something went wrong";

  const message = notFound
    ? "The book you're looking for doesn't exist or has been removed."
    : backendDown
    ? "Make sure your Go backend is running on port 8080, then retry."
    : apiError?.message || "An unexpected error occurred. Please try again.";

  return (
    <section className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-20 sm:py-28">
      <div className="flex flex-col items-center justify-center text-center gap-4">
        <div className="rounded-full bg-orange-100 dark:bg-orange-500/15 p-4">
          <AlertCircle className="h-10 w-10 text-orange-500" />
        </div>
        <div className="space-y-1">
          <h1 className="text-2xl font-bold text-zinc-950 dark:text-zinc-50">
            {title}
          </h1>
          <p className="text-zinc-600 dark:text-zinc-400 max-w-md">{message}</p>
        </div>
        <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
          <Button
            variant="outline"
            size="sm"
            className="border-zinc-300 dark:border-zinc-700 hover:-translate-y-0.5 transition-all"
            onClick={onRetry}
          >
            <Loader2 className="h-4 w-4" />
            Retry
          </Button>
          <Button
            asChild
            size="sm"
            variant="ghost"
            className="hover:-translate-y-0.5 transition-all"
          >
            <Link href="/">
              <ArrowLeft className="h-4 w-4" />
              Back to home
            </Link>
          </Button>
        </div>
      </div>
    </section>
  );
}

/**
 * Client component that receives the bookId as a prop (resolved by the server
 * component page.tsx via async params). Also falls back to useParams() if
 * the server-prop is missing (defensive — handles Next.js 16 edge cases where
 * async params in route groups don't resolve correctly).
 *
 */
export function BookDetailClient({ bookId: serverBookId }: { bookId: string }) {
  // Fallback: if the server component didn't resolve bookId correctly,
  // try useParams() (client-side hook) as a secondary source.
  const params = useParams<{ bookId?: string; bookid?: string }>();
  const bookId = serverBookId || params?.bookId || params?.bookid || "";
  // Defensive guard — don't fire the query if bookId is missing or invalid.
  const isValidBookId = Boolean(bookId) && bookId !== "undefined" && bookId !== "null" && bookId !== "";

  const {
    data: book,
    isLoading,
    isError,
    error,
    refetch,
  } = useQuery({
    queryKey: ["book", bookId],
    queryFn: () => {
      return getBook(bookId);
    },
    enabled: isValidBookId, // don't fire if bookId is missing/invalid
    retry: 1,
    throwOnError: false,
  });
  
  if (!isValidBookId || isLoading) {
    return (
      <>
        <Navbar />
        <main className="flex-1 bg-white dark:bg-zinc-950">
          {isValidBookId ? (
            <BookDetailSkeleton />
          ) : (
            <BookDetailError
              error={new ApiError("Invalid book ID in URL", 400)}
              onRetry={() => refetch()}
            />
          )}
        </main>
      </>
    );
  }

  return (
    <>
      <Navbar />
      <main className="flex-1 bg-white dark:bg-zinc-950">
        {isLoading && <BookDetailSkeleton />}

        {isError && <BookDetailError error={error} onRetry={refetch} />}

        {book && (
          <>
            <BookHero book={book} />

            <motion.section
              id="chapters"
              initial={{ opacity: 0, y: 12 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: "-60px" }}
              transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
              className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16 scroll-mt-16"
              aria-label="Table of Contents"
            >
              <div className="flex items-center gap-2 mb-6">
                <BookOpen className="h-6 w-6 text-orange-500" />
                <h2 className="text-2xl sm:text-3xl font-bold text-zinc-950 dark:text-zinc-50">
                  Table of Contents
                </h2>
              </div>
              <ChapterList bookId={bookId} />
            </motion.section>
          </>
        )}
      </main>
    </>
  );
}
