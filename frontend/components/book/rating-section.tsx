"use client";

import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Star, Loader2, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { StarRating } from "@/components/book/star-rating";
import { rateBook, getBookRatingStats, getMyRating, deleteMyRating } from "@/lib/api/rating";
import { useAuthStore } from "@/stores/auth-store";
import { ApiError } from "@/types/api";

interface RatingSectionProps {
  bookId: string;
}

// Query keys.
const QK_STATS = (bookId: string) => ["book-rating-stats", bookId] as const;
const QK_MY = (bookId: string) => ["book-my-rating", bookId] as const;

const STATS_STALE_TIME = 2 * 60 * 1000;

export function RatingSection({ bookId }: RatingSectionProps) {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const queryClient = useQueryClient();

  // Public aggregate stats (rating_count + rating_avg).
  const { data: stats } = useQuery({
    queryKey: QK_STATS(bookId),
    queryFn: () => getBookRatingStats(bookId),
    staleTime: STATS_STALE_TIME,
    retry: 1,
    throwOnError: false,
  });

  // Authenticated user's own rating (only fetch if authenticated).
  const { data: myRating } = useQuery({
    queryKey: QK_MY(bookId),
    queryFn: () => getMyRating(bookId),
    enabled: isAuthenticated,
    staleTime: STATS_STALE_TIME,
    retry: 1,
    throwOnError: false,
  });

  const [hoverScore, setHoverScore] = useState(0);

  const myScore = myRating?.score ?? 0;
  const displayScore = hoverScore || myScore;

  // ── Mutation: rate book ──
  const rateMutation = useMutation({
    mutationFn: (score: number) => rateBook(bookId, score),
    onSuccess: (updatedStats, score) => {
      // Update caches directly for instant UI + invalidate for safety.
      queryClient.setQueryData(QK_STATS(bookId), updatedStats);
      queryClient.setQueryData(QK_MY(bookId), { score });
      toast.success(`You rated this book ${score} star${score > 1 ? "s" : ""}`);
    },
    onError: (err) => {
      const message =
        err instanceof ApiError
          ? err.code === 0
            ? "Backend not reachable. Make sure your Go backend is running."
            : err.message
          : "Failed to rate book.";
      toast.error(message);
    },
  });

  // ── Mutation: delete my rating ──
  const deleteMutation = useMutation({
    mutationFn: () => deleteMyRating(bookId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: QK_STATS(bookId) });
      queryClient.invalidateQueries({ queryKey: QK_MY(bookId) });
      toast.success("Your rating removed");
    },
    onError: (err) => {
      const message =
        err instanceof ApiError
          ? err.code === 0
            ? "Backend not reachable. Make sure your Go backend is running."
            : err.message
          : "Failed to remove rating.";
      toast.error(message);
    },
  });

  function handleRate(score: number) {
    if (!isAuthenticated) {
      toast.info("Sign in to rate this book");
      return;
    }
    // useMutation prevents double-submit — isPending is synchronous.
    if (rateMutation.isPending) return;
    rateMutation.mutate(score);
  }

  function handleDeleteRating() {
    if (deleteMutation.isPending) return;
    deleteMutation.mutate();
  }

  const isBusy = rateMutation.isPending || deleteMutation.isPending;

  const avgRating = stats?.rating_avg ?? 0;
  const ratingCount = stats?.rating_count ?? 0;

  return (
    <div className="flex flex-col gap-4 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5">
      {/* Section header */}
      <div className="flex items-center gap-2">
        <Star className="h-4 w-4 text-orange-500" />
        <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
          Rating
        </h3>
      </div>

      <div className="flex flex-col sm:flex-row sm:items-center gap-6">
        {/* Average rating (large display) */}
        <div className="flex flex-col items-center justify-center gap-1 sm:shrink-0 sm:w-32">
          <div className="flex items-baseline gap-1">
            <span className="text-4xl font-bold text-zinc-950 dark:text-zinc-50">
              {avgRating > 0 ? avgRating.toFixed(1) : "—"}
            </span>
            <span className="text-base text-zinc-400">/5</span>
          </div>
          <StarRating value={Math.round(avgRating)} size="sm" />
          <span className="text-xs text-zinc-500 dark:text-zinc-400">
            {ratingCount} {ratingCount === 1 ? "rating" : "ratings"}
          </span>
        </div>

        {/* Vertical divider on desktop */}
        <div className="hidden sm:block w-px h-20 bg-zinc-200 dark:bg-zinc-800" />

        {/* User rating picker */}
        <div className="flex-1 flex flex-col gap-3">
          {isAuthenticated ? (
            <>
              <div>
                <p className="text-sm font-medium text-zinc-700 dark:text-zinc-300 mb-2">
                  {myScore > 0 ? "Your rating" : "Rate this book"}
                </p>
                <StarRating
                  value={displayScore}
                  interactive
                  size="lg"
                  disabled={isBusy}
                  onChange={handleRate}
                />
                {rateMutation.isPending && (
                  <span className="ml-2 text-xs text-zinc-400 inline-flex items-center gap-1">
                    <Loader2 className="h-3 w-3 animate-spin" />
                    Saving...
                  </span>
                )}
              </div>
              {myScore > 0 && !rateMutation.isPending && (
                <Button
                  size="sm"
                  variant="ghost"
                  className="text-xs text-zinc-500 hover:text-rose-600 dark:hover:text-rose-400 w-fit"
                  onClick={handleDeleteRating}
                  disabled={isBusy}
                >
                  {deleteMutation.isPending ? (
                    <Loader2 className="h-3 w-3 animate-spin" />
                  ) : (
                    <Trash2 className="h-3 w-3" />
                  )}
                  Remove my rating
                </Button>
              )}
            </>
          ) : (
            <div className="flex flex-col gap-2">
              <p className="text-sm text-zinc-500 dark:text-zinc-400">
                Sign in to rate this book.
              </p>
              <StarRating value={0} size="md" disabled />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
