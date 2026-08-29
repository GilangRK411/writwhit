"use client";

import { motion, type Variants } from "framer-motion";
import { useQuery } from "@tanstack/react-query";
import { AlertCircle, BookOpen } from "lucide-react";
import { BookCard } from "@/components/book/book-card";
import { Skeleton } from "@/components/ui/skeleton";
import { listBooks } from "@/lib/api/books";
import { ROUTES } from "@/lib/router";
import type { BookResponse } from "@/types/api";
import { ApiError } from "@/types/api";

const GRID_PARENT: Variants = {
  hidden: {},
  show: { transition: { staggerChildren: 0.08 } },
};

const GRID_ITEM: Variants = {
  hidden: { opacity: 0, y: 20 },
  show: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.4, ease: [0.22, 1, 0.36, 1] },
  },
};

function FeaturedSkeleton() {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-6">
      {Array.from({ length: 4 }).map((_, i) => (
        <div
          key={i}
          className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 overflow-hidden"
        >
          <Skeleton className="aspect-[3/4] w-full rounded-none" />
          <div className="p-4 flex flex-col gap-2">
            <Skeleton className="h-3 w-24" />
            <Skeleton className="h-3 w-full" />
            <Skeleton className="h-3 w-5/6" />
            <Skeleton className="h-4 w-full mt-2" />
          </div>
        </div>
      ))}
    </div>
  );
}

function FeaturedError({ message }: { message: string }) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 py-12 text-center rounded-xl border border-dashed border-zinc-200 dark:border-zinc-800">
      <AlertCircle className="h-8 w-8 text-orange-500" />
      <p className="text-zinc-700 dark:text-zinc-200 font-medium text-sm">
        Couldn&apos;t load featured books
      </p>
      <p className="text-xs text-zinc-500 dark:text-zinc-400 max-w-md">
        {message}
      </p>
    </div>
  );
}

function FeaturedEmpty() {
  return (
    <div className="flex flex-col items-center justify-center gap-3 py-12 text-center rounded-xl border border-dashed border-zinc-200 dark:border-zinc-800">
      <BookOpen className="h-8 w-8 text-zinc-400" />
      <p className="text-zinc-700 dark:text-zinc-200 font-medium text-sm">
        No books published yet
      </p>
      <p className="text-xs text-zinc-500 dark:text-zinc-400">
        Be the first to publish on WritWhit.
      </p>
    </div>
  );
}

export function FeaturedBooks() {
  const { data, isLoading, isError, error } = useQuery({
    queryKey: ["books", "featured"],
    queryFn: () => listBooks(1, 4),
    retry: 1,
    throwOnError: false,
  });

  const books: BookResponse[] = data?.items ?? [];

  return (
    <section className="relative bg-white dark:bg-zinc-950">
      <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 sm:py-24">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8 sm:mb-10">
          <div>
            <p className="text-xs font-semibold tracking-widest uppercase text-orange-600 dark:text-orange-500">
              Trending now
            </p>
            <h2 className="mt-3 text-3xl sm:text-4xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50">
              Featured Books
            </h2>
            <p className="mt-2 text-zinc-600 dark:text-zinc-400">
              A taste of what readers are loving on WritWhit right now.
            </p>
          </div>
          <a
            href={ROUTES.HOME}
            className="text-orange-600 hover:text-orange-700 dark:text-orange-500 dark:hover:text-orange-400 font-medium text-sm"
          >
            Browse all books →
          </a>
        </div>

        {isLoading ? (
          <FeaturedSkeleton />
        ) : isError ? (
          <FeaturedError
            message={
              error instanceof ApiError && error.code === 0
                ? "Backend not reachable. Make sure your Go backend is running on port 8080."
                : error instanceof ApiError
                ? error.message
                : "Something went wrong."
            }
          />
        ) : books.length === 0 ? (
          <FeaturedEmpty />
        ) : (
          <motion.div
            variants={GRID_PARENT}
            initial="hidden"
            whileInView="show"
            viewport={{ once: true, margin: "-50px" }}
            className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-6"
          >
            {books.map((book) => (
              <motion.div key={book.id} variants={GRID_ITEM}>
                <BookCard book={book} />
              </motion.div>
            ))}
          </motion.div>
        )}
      </div>
    </section>
  );
}
