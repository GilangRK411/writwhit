"use client";

import { useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { motion } from "framer-motion";
import {
  AlertCircle,
  ArrowLeft,
  BookOpen,
  Loader2,
  MessageSquare,
  Plus,
} from "lucide-react";
import { Navbar } from "@/components/layouts/navbar";
import { BookHero } from "@/components/book/book-hero";
import { ChapterList } from "@/components/book/chapter-list";
import { CommentsAndRating } from "@/components/book/comment-and-rating";
import { ArcCreateDialog } from "@/components/book/arc-create-dialog";
import { ChapterCreateDialog } from "@/components/book/chapter-create-dialog";
import { getBook } from "@/lib/api/books";
import { listArcsByBook } from "@/lib/api/arcs";
import { useAuthStore } from "@/stores/auth-store";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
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
 * Book detail page — single client component (no separate client wrapper).
 *
 * CRITICAL — Next.js 16 case-sensitivity bug:
 * In Next.js 16, the params key for a dynamic route segment like [bookId]
 * may be normalized to LOWERCASE. So `useParams()` returns `{ bookid: "..." }`
 * (lowercase) even though the folder is `[bookId]` (camelCase). We check
 * BOTH casings to handle this — do NOT revert to a single-casing lookup.
 *
 * Debug logging is included — check the browser console (F12 → Console) for
 * [DEBUG] messages to trace where bookId comes from.
 */
export default function BookDetailPage() {
  // Both casings — Next.js 16 normalizes param keys to lowercase in some setups.
  const params = useParams<{ bookId?: string; bookid?: string }>();
  const bookId = params?.bookId || params?.bookid || "";

  // Read the auth store reactively so the UI updates when the user logs in/out.
  const currentUser = useAuthStore((s) => s.user);
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);

  // Debug logging — helps identify the source of undefined bookId.
  console.log("[DEBUG] BookDetailPage:", {
    paramsBookId: params?.bookId,
    paramsbookid: params?.bookid,
    finalBookId: bookId,
    isAuthenticated,
    currentUserId: currentUser?.id,
  });

  // Defensive guard — don't fire the query if bookId is missing or invalid.
  const isValidBookId =
    Boolean(bookId) &&
    bookId !== "undefined" &&
    bookId !== "null" &&
    bookId !== "";

  console.log(
    "[DEBUG] isValidBookId:",
    isValidBookId,
    "— will query fire?",
    isValidBookId
  );

  const {
    data: book,
    isLoading,
    isError,
    error,
    refetch,
  } = useQuery({
    queryKey: ["book", bookId],
    queryFn: () => {
      console.log(
        "[DEBUG] queryFn EXECUTED — calling getBook with bookId:",
        bookId
      );
      return getBook(bookId);
    },
    enabled: isValidBookId,
    retry: 1,
    throwOnError: false,
  });

  console.log("[DEBUG] Query state:", {
    isLoading,
    isError,
    hasData: !!book,
    bookId,
  });

  // Fetch arcs only when we have a book + the current user is the author.
  // Arcs are an authoring tool — readers never see them. The fetched list
  // is passed to ChapterCreateDialog so authors can pick an arc when adding
  // a chapter. The ArcList component re-fetches the same query internally
  // via TanStack Query (cached, so no double network call).
  const isAuthor =
    isAuthenticated && !!currentUser && !!book?.user_id && currentUser.id === book.user_id;

  const { data: arcs } = useQuery({
    queryKey: ["arcs", bookId],
    queryFn: () => listArcsByBook(bookId),
    enabled: isValidBookId && isAuthor,
    retry: 1,
    throwOnError: false,
  });

  // Dialog open states — managed here so the page owns the section headers
  // and the buttons that open them.
  const [arcDialogOpen, setArcDialogOpen] = useState(false);
  const [chapterDialogOpen, setChapterDialogOpen] = useState(false);
  // Track whether BookHero is in edit mode — when true, the rest of the page
  // (Table of Contents) gets a "liquid glass" overlay + all actions disabled.
  const [isBookEditing, setIsBookEditing] = useState(false);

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
        {isError && <BookDetailError error={error} onRetry={refetch} />}

        {book && (
          <>
            <BookHero
              book={book}
              isAuthor={isAuthor}
              onEditingChange={setIsBookEditing}
            />

            {/* Table of Contents + Comments & Rating — tabbed navigation.
                Tab 1: Content (chapters + arcs)
                Tab 2: Comments and Rating (comments list + rating picker)
                When BookHero is in edit mode, this entire section gets a
                "liquid glass" overlay + all interactive elements disabled. */}
            <motion.section
              id="chapters"
              initial={{ opacity: 0, y: 12 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: "-60px" }}
              transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
              className={`relative max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16 scroll-mt-16 transition-all duration-300 ${
                isBookEditing
                  ? "pointer-events-none select-none blur-[2px] opacity-50 grayscale"
                  : ""
              }`}
              aria-label="Book content + discussions"
            >
              <Tabs defaultValue="content" className="w-full">
                <TabsList className="bg-zinc-100 dark:bg-zinc-900 h-11 w-full sm:w-auto">
                  <TabsTrigger value="content" className="gap-2 flex-1 sm:flex-none">
                    <BookOpen className="h-4 w-4" />
                    Content
                  </TabsTrigger>
                  <TabsTrigger value="comments" className="gap-2 flex-1 sm:flex-none">
                    <MessageSquare className="h-4 w-4" />
                    Comments &amp; Rating
                  </TabsTrigger>
                </TabsList>

                {/* Content tab */}
                <TabsContent value="content" className="mt-6">
                  <div className="flex items-center justify-between gap-3 mb-6 flex-wrap">
                    <div className="flex items-center gap-2">
                      <BookOpen className="h-6 w-6 text-orange-500" />
                      <h2 className="text-2xl sm:text-3xl font-bold text-zinc-950 dark:text-zinc-50">
                        Table of Contents
                      </h2>
                    </div>
                    {isAuthor && (
                      <div className="flex items-center gap-2 flex-wrap">
                        <Button
                          variant="outline"
                          className="border-zinc-300 dark:border-zinc-700 hover:-translate-y-0.5 hover:shadow-md transition-all"
                          onClick={() => setArcDialogOpen(true)}
                          disabled={isBookEditing}
                        >
                          <Plus className="h-4 w-4" />
                          New Arc
                        </Button>
                        <Button
                          className="bg-orange-500 hover:bg-orange-600 text-white hover:-translate-y-0.5 hover:shadow-lg hover:shadow-orange-500/30 transition-all"
                          onClick={() => setChapterDialogOpen(true)}
                          disabled={isBookEditing}
                        >
                          <Plus className="h-4 w-4" />
                          New Chapter
                        </Button>
                      </div>
                    )}
                  </div>
                  <ChapterList
                    bookId={bookId}
                    isAuthor={isAuthor}
                    disabled={isBookEditing}
                  />
                </TabsContent>

                {/* Comments & Rating tab */}
                <TabsContent value="comments" className="mt-6">
                  <CommentsAndRating bookId={bookId} />
                </TabsContent>
              </Tabs>
            </motion.section>
          </>
        )}
      </main>

      {/* Dialogs — rendered at the page level so they overlay everything. */}
      {book && isAuthor && (
        <>
          <ArcCreateDialog
            bookId={bookId}
            open={arcDialogOpen}
            onOpenChange={setArcDialogOpen}
          />
          <ChapterCreateDialog
            bookId={bookId}
            arcs={arcs ?? []}
            open={chapterDialogOpen}
            onOpenChange={setChapterDialogOpen}
          />
        </>
      )}
    </>
  );
}