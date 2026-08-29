"use client";

import { useQuery } from "@tanstack/react-query";
import { Flame, Sparkles, Clock, AlertCircle } from "lucide-react";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { BookCard } from "@/components/book/book-card";
import { listBooks } from "@/lib/api/books";
import { reloadPage } from "@/lib/router";
import type { BookResponse } from "@/types/api";
import { ApiError } from "@/types/api";

type TabKey = "recommended" | "trending" | "new";

function BookGrid({ books }: { books: BookResponse[] }) {
  if (books.length === 0) {
    return (
      <div className="text-center py-16 text-zinc-500 dark:text-zinc-400">
        No books found.
      </div>
    );
  }
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-6">
      {books.map((book) => (
        <BookCard key={book.id} book={book} />
      ))}
    </div>
  );
}

function BookGridSkeleton() {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-6">
      {Array.from({ length: 8 }).map((_, i) => (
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

function ErrorState({ message }: { message: string }) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 py-16 text-center">
      <AlertCircle className="h-10 w-10 text-orange-500" />
      <div>
        <p className="text-zinc-700 dark:text-zinc-200 font-medium">
          Couldn&apos;t load books
        </p>
        <p className="text-sm text-zinc-500 dark:text-zinc-400 mt-1">
          {message}
        </p>
      </div>
      <Button
        variant="outline"
        size="sm"
        className="mt-2 border-zinc-300 dark:border-zinc-700"
        onClick={() => reloadPage()}
      >
        Retry
      </Button>
    </div>
  );
}

function FeedTab({ tab }: { tab: TabKey }) {
  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ["books", tab],
    queryFn: () => listBooks(1, 12),
    retry: 1,
    throwOnError: false,
  });

  if (isLoading) return <BookGridSkeleton />;

  if (isError) {
    const err = error instanceof ApiError ? error : null;
    const message =
      err?.code === 0
        ? "Backend not reachable. Make sure your Go backend is running on port 8080."
        : err?.message || "Something went wrong.";
    return <ErrorState message={message} />;
  }

  if (!data || data.items.length === 0) {
    return (
      <div className="text-center py-16 text-zinc-500 dark:text-zinc-400">
        <p className="font-medium">No books published yet.</p>
        <p className="text-sm mt-1">Be the first — create a book to get started.</p>
        <Button
          variant="default"
          size="sm"
          className="mt-4 bg-orange-500 hover:bg-orange-600 text-white"
          onClick={() => refetch()}
        >
          Refresh
        </Button>
      </div>
    );
  }

  return <BookGrid books={data.items} />;
}

export function BookFeed() {
  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-6 sm:mb-8">
        <div>
          <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50">
            For You
          </h1>
          <p className="mt-1 text-zinc-600 dark:text-zinc-400">
            Fresh stories, hand-picked for your taste.
          </p>
        </div>
      </div>

      <Tabs defaultValue="recommended" className="w-full">
        <TabsList className="bg-zinc-100 dark:bg-zinc-900 h-10 p-1">
          <TabsTrigger value="recommended" className="gap-1.5">
            <Sparkles className="h-4 w-4" />
            Recommended
          </TabsTrigger>
          <TabsTrigger value="trending" className="gap-1.5">
            <Flame className="h-4 w-4" />
            Trending
          </TabsTrigger>
          <TabsTrigger value="new" className="gap-1.5">
            <Clock className="h-4 w-4" />
            New
          </TabsTrigger>
        </TabsList>
        <TabsContent value="recommended" className="mt-6">
          <FeedTab tab="recommended" />
        </TabsContent>
        <TabsContent value="trending" className="mt-6">
          <FeedTab tab="trending" />
        </TabsContent>
        <TabsContent value="new" className="mt-6">
          <FeedTab tab="new" />
        </TabsContent>
      </Tabs>
    </div>
  );
}
