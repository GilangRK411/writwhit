"use client";

import { BookOpen, FileText, SkipForward, ArrowLeft, AlertCircle, PenSquare, Loader2 } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { Navbar } from "@/components/layouts/navbar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { getBook } from "@/lib/api/books";
import { ROUTES, navigate } from "@/lib/router";

export default function CreateBookChapterPage() {
  const searchParams = useSearchParams();
  const bookId = searchParams.get("bookId") ?? "";

  // ── Fetch book title (only if bookId exists) ──
  const { data: book, isLoading: bookLoading } = useQuery({
    queryKey: ["book", bookId],
    queryFn: () => getBook(bookId),
    enabled: Boolean(bookId),
    retry: 1,
    throwOnError: false,
  });

  function handleSkip() {
    navigate(ROUTES.HOME);
  }

  // ── No bookId → user accessed page directly without creating a book ──
  if (!bookId) {
    return (
      <>
        <Navbar />
        <main className="flex-1 bg-zinc-50 dark:bg-zinc-950">
          <div className="max-w-2xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-14">
            <div className="flex flex-col items-center text-center gap-3 mb-10">
              <div className="rounded-full bg-amber-100 dark:bg-amber-500/15 p-3">
                <AlertCircle className="h-7 w-7 text-amber-500" />
              </div>
              <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50">
                Create a Book First
              </h1>
              <p className="text-sm text-zinc-500 dark:text-zinc-400 max-w-md">
                You need to create a book before you can add chapters. Head over
                to the Create Book page to get started.
              </p>
            </div>

            <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-8 shadow-sm flex flex-col items-center gap-4">
              <p className="text-sm text-zinc-600 dark:text-zinc-400 text-center max-w-sm">
                Once you&apos;ve created a book, you&apos;ll be automatically
                redirected here to add your first chapter.
              </p>
              <Button
                className="bg-orange-500 hover:bg-orange-600 text-white gap-1.5"
                onClick={() => navigate(ROUTES.CREATE_BOOK)}
              >
                <PenSquare className="h-4 w-4" />
                Create a Book
              </Button>
            </div>
          </div>
        </main>
      </>
    );
  }

  return (
    <>
      <Navbar />
      <main className="flex-1 bg-zinc-50 dark:bg-zinc-950">
        <div className="max-w-2xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-14">
          {/* ── Header ── */}
          <div className="flex flex-col items-center text-center gap-3 mb-10">
            <div className="rounded-full bg-orange-100 dark:bg-orange-500/15 p-3">
              <FileText className="h-7 w-7 text-orange-500" />
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50">
              Add Your First Chapter
            </h1>
            {/* ── Book title display ── */}
            <div className="flex items-center gap-2 text-sm text-zinc-500 dark:text-zinc-400">
              <span>for</span>
              {bookLoading ? (
                <Skeleton className="h-4 w-32" />
              ) : book ? (
                <span className="font-semibold text-orange-600 dark:text-orange-400">
                  {book.title}
                </span>
              ) : (
                <span className="text-zinc-400 italic">Book not found</span>
              )}
            </div>
            <p className="text-sm text-zinc-500 dark:text-zinc-400 max-w-md mt-2">
              Your book is ready! Now you can start writing your first chapter.
              Not ready yet? No worries — you can skip this and come back later.
            </p>
          </div>

          {/* ── Placeholder Card ── */}
          <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-6 sm:p-8 shadow-sm">
            <div className="flex flex-col gap-5">
              {/* Chapter title (visual only) */}
              <div className="flex flex-col gap-2">
                <Label htmlFor="chapter-title" className="text-sm font-medium text-zinc-700 dark:text-zinc-300">
                  Chapter Title
                </Label>
                <Input
                  id="chapter-title"
                  type="text"
                  placeholder="e.g. The Beginning"
                  disabled
                  className="bg-zinc-50 dark:bg-zinc-950"
                />
              </div>

              {/* Chapter summary (visual only) */}
              <div className="flex flex-col gap-2">
                <Label htmlFor="chapter-summary" className="text-sm font-medium text-zinc-700 dark:text-zinc-300">
                  Summary <span className="text-zinc-400">(optional)</span>
                </Label>
                <Textarea
                  id="chapter-summary"
                  placeholder="A short summary of this chapter..."
                  rows={3}
                  disabled
                  className="resize-none bg-zinc-50 dark:bg-zinc-950"
                />
              </div>

              {/* Divider */}
              <div className="flex items-center gap-3 py-2">
                <span className="h-px flex-1 bg-zinc-200 dark:bg-zinc-800" />
                <span className="text-xs text-zinc-400 dark:text-zinc-500">
                  Chapter content editor will appear here
                </span>
                <span className="h-px flex-1 bg-zinc-200 dark:bg-zinc-800" />
              </div>

              {/* Placeholder content area */}
              <div className="rounded-lg border border-dashed border-zinc-200 dark:border-zinc-800 p-8 text-center">
                <BookOpen className="h-8 w-8 text-zinc-300 dark:text-zinc-600 mx-auto mb-2" />
                <p className="text-sm text-zinc-400 dark:text-zinc-500">
                  Chapter creation is coming soon.
                </p>
              </div>

              {/* Actions */}
              <div className="flex items-center justify-between gap-3 pt-2">
                <Button
                  variant="ghost"
                  size="sm"
                  className="text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100"
                  onClick={() => navigate(ROUTES.HOME)}
                >
                  <ArrowLeft className="h-4 w-4" />
                  Back to Home
                </Button>
                <Button
                  variant="outline"
                  className="border-orange-200 dark:border-orange-900/50 text-orange-600 dark:text-orange-400 hover:bg-orange-50 dark:hover:bg-orange-500/10 hover:border-orange-300 dark:hover:border-orange-700 gap-1.5"
                  onClick={handleSkip}
                >
                  <SkipForward className="h-4 w-4" />
                  Skip for now
                </Button>
              </div>
            </div>
          </div>

          {/* ── Helper note ── */}
          <div className="flex items-center justify-center gap-2 mt-6 text-xs text-zinc-400 dark:text-zinc-500">
            <p>
              You can add chapters anytime from your book&apos;s page.
            </p>
          </div>
        </div>
      </main>
    </>
  );
}
