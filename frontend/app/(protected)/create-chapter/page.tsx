"use client";

import { useState, useRef } from "react";
import { useSearchParams } from "next/navigation";
import { useMutation, useQuery } from "@tanstack/react-query";
import {
  Loader2,
  Upload,
  ImageIcon,
  Trash2,
  AlertCircle,
  PenSquare,
  FileText,
} from "lucide-react";
import { toast } from "sonner";
import { Navbar } from "@/components/layouts/navbar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { createChapter, uploadChapterCover } from "@/lib/api/chapter";
import { getBook } from "@/lib/api/books";
import { ROUTES, navigate, buildChapterPath } from "@/lib/router";
import { ApiError } from "@/types/api";

export default function CreateBookChapterPage() {
  const searchParams = useSearchParams();
  const bookId = searchParams.get("bookId") ?? "";

  // ── Form state ──
  const [title, setTitle] = useState("");
  const [summary, setSummary] = useState("");
  const [coverFile, setCoverFile] = useState<File | null>(null);
  const [coverPreview, setCoverPreview] = useState<string | null>(null);
  const coverFileRef = useRef<HTMLInputElement>(null);

  // ── Fetch book title (for context display) ──
  const { data: book, isLoading: bookLoading } = useQuery({
    queryKey: ["book", bookId],
    queryFn: () => getBook(bookId),
    enabled: Boolean(bookId),
    retry: 1,
    throwOnError: false,
  });

  // ── Create chapter mutation ──
  const createMutation = useMutation({
    mutationFn: async () => {
      if (!title.trim()) {
        throw new Error("Chapter title is required");
      }
      const chapter = await createChapter(bookId, {
        title: title.trim(),
        summary: summary.trim() || undefined,
      });
      if (coverFile) {
        try {
          await uploadChapterCover(chapter.id, coverFile);
        } catch (err) {
          console.warn("[create-chapter] cover upload failed:", err);
          toast.warning("Chapter created, but cover upload failed", {
            description: "You can upload the cover later from the chapter page.",
          });
        }
      }

      return chapter;
    },
    onSuccess: (chapter) => {
      toast.success("Chapter created!", {
        description: `"${chapter.title}" is ready. Start writing your content.`,
      });
      navigate(`${buildChapterPath(chapter.id)}?edit=content`);
    },
    onError: (err: unknown) => {
      const message =
        err instanceof ApiError
          ? err.code === 0
            ? "Server not reachable, try again later."
            : err.message
          : err instanceof Error
            ? err.message
            : "Something went wrong. Please try again.";
      toast.error("Couldn't create chapter", { description: message });
    },
  });

  // ── Cover handlers ──
  function handleCoverSelect(file: File | undefined) {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      toast.error("Please select an image file");
      return;
    }
    setCoverFile(file);
    setCoverPreview(URL.createObjectURL(file));
  }

  function handleCoverClear() {
    setCoverFile(null);
    if (coverPreview) URL.revokeObjectURL(coverPreview);
    setCoverPreview(null);
    if (coverFileRef.current) coverFileRef.current.value = "";
  }

  function handlePublish() {
    createMutation.mutate();
  }

  const canPublish = title.trim().length > 0 && !createMutation.isPending;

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
        {/* ── Header bar ── */}
        <div className="sticky top-16 z-30 bg-white/90 dark:bg-zinc-950/90 backdrop-blur-md border-b border-zinc-200 dark:border-zinc-800">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 h-14 flex items-center justify-between gap-4">
            <div className="flex items-center gap-2 min-w-0">
              <FileText className="h-5 w-5 text-orange-500 shrink-0" />
              <h1 className="text-lg sm:text-xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50 truncate">
                Create Chapter
              </h1>
              {bookLoading ? (
                <Skeleton className="h-4 w-24 shrink-0" />
              ) : book ? (
                <span className="text-sm text-zinc-500 dark:text-zinc-400 truncate">
                  for <span className="font-semibold text-orange-600 dark:text-orange-400">{book.title}</span>
                </span>
              ) : null}
            </div>
            <Button
              size="sm"
              className="bg-zinc-900 hover:bg-zinc-800 dark:bg-white dark:hover:bg-zinc-200 dark:text-zinc-950 text-white gap-1.5"
              onClick={handlePublish}
              disabled={!canPublish}
            >
              {createMutation.isPending && (
                <Loader2 className="h-4 w-4 animate-spin" />
              )}
              Publish Chapter
            </Button>
          </div>
        </div>

        {/* ── Main content: single column (cover on top, form below) ── */}
        <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12 flex flex-col gap-8">
          {/* ── Cover upload (horizontal banner) ── */}
          <div className="flex flex-col gap-3">
            <Label className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 px-1">
              Cover Image <span className="text-zinc-400 font-normal">(optional)</span>
            </Label>
            {coverPreview ? (
              <div className="relative w-full aspect-[3/1] rounded-xl overflow-hidden border border-zinc-200 dark:border-zinc-800 group shadow-sm">
                <img
                  src={coverPreview}
                  alt="Cover preview"
                  className="w-full h-full object-cover"
                />
                <div className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => coverFileRef.current?.click()}
                    disabled={createMutation.isPending}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-white/90 dark:bg-zinc-900/90 text-xs font-medium text-zinc-800 dark:text-zinc-100 hover:bg-white dark:hover:bg-zinc-800 transition-colors"
                  >
                    <Upload className="h-3.5 w-3.5" />
                    Replace
                  </button>
                  <button
                    type="button"
                    onClick={handleCoverClear}
                    disabled={createMutation.isPending}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-rose-500/90 text-xs font-medium text-white hover:bg-rose-500 transition-colors"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Remove
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => coverFileRef.current?.click()}
                disabled={createMutation.isPending}
                className="flex items-center justify-center gap-3 w-full aspect-[3/1] rounded-xl border-2 border-dashed border-zinc-300 dark:border-zinc-700 text-zinc-400 hover:text-orange-500 hover:border-orange-400 dark:hover:border-orange-500/50 hover:bg-orange-50/30 dark:hover:bg-orange-500/5 transition-all bg-white dark:bg-zinc-900"
              >
                <div className="rounded-full bg-zinc-100 dark:bg-zinc-800 p-3 shrink-0">
                  <ImageIcon className="h-6 w-6" />
                </div>
                <div className="flex flex-col items-start gap-0.5">
                  <span className="text-sm font-medium">Add Cover Image</span>
                  <span className="text-xs text-zinc-400 dark:text-zinc-500">Click to upload</span>
                </div>
              </button>
            )}
            <input
              ref={coverFileRef}
              type="file"
              accept="image/*"
              onChange={(e) => handleCoverSelect(e.target.files?.[0])}
              className="hidden"
              aria-hidden
            />
            <p className="text-xs text-zinc-400 dark:text-zinc-500 text-center italic">
              Recommended size: 1600×500 pixels
            </p>
          </div>

          {/* ── Form ── */}
          <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 shadow-sm p-6 sm:p-8 flex flex-col gap-8">
            {/* ── Title ── */}
            <div className="flex flex-col gap-2">
              <div className="flex items-center justify-between">
                <Label htmlFor="chapter-title" className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                  Chapter Title <span className="text-rose-500">*</span>
                </Label>
                <span className="text-xs text-zinc-400 dark:text-zinc-500 tabular-nums">
                  {title.length}/200
                </span>
              </div>
              <Input
                id="chapter-title"
                type="text"
                placeholder="e.g. The Beginning"
                value={title}
                onChange={(e) => setTitle(e.target.value.slice(0, 200))}
                disabled={createMutation.isPending}
                autoComplete="off"
                className="text-base"
              />
            </div>

            {/* ── Summary ── */}
            <div className="flex flex-col gap-2">
              <div className="flex items-center justify-between">
                <Label htmlFor="chapter-summary" className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                  Summary <span className="text-zinc-400 font-normal">(optional)</span>
                </Label>
                <span className="text-xs text-zinc-400 dark:text-zinc-500 tabular-nums">
                  {summary.length}/1000
                </span>
              </div>
              <Textarea
                id="chapter-summary"
                placeholder="A short summary of this chapter..."
                rows={4}
                value={summary}
                onChange={(e) => setSummary(e.target.value.slice(0, 1000))}
                disabled={createMutation.isPending}
                className="resize-none"
              />
            </div>

            {/* ── Helper note ── */}
            <div className="flex items-start gap-2 text-xs text-zinc-400 dark:text-zinc-500">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <p>
                After publishing, you&apos;ll be redirected to the chapter
                page in Edit Content mode where you can start writing
                paragraphs.
              </p>
            </div>
          </div>
        </div>
      </main>
    </>
  );
}
