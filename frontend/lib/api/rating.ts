"use client";

import { apiGet, apiPost, apiDelete } from "@/lib/api/client";
import type { BookRatingStats, BookMyRating } from "@/types/api";

/**
 * GET /books/:id/ratings → BookRatingStats {rating_count, rating_avg}.
 * Public endpoint — returns aggregate rating stats for a book.
 */
export async function getBookRatingStats(
  bookId: string
): Promise<BookRatingStats> {
  return apiGet<BookRatingStats>(`/books/${bookId}/ratings`);
}

/**
 * GET /books/:id/rating → BookMyRating {score}.
 * Auth-gated — returns the current user's rating score (1-5), or 0 if no rating.
 */
export async function getMyRating(bookId: string): Promise<BookMyRating> {
  return apiGet<BookMyRating>(`/books/${bookId}/rating`);
}

/**
 * POST /books/:id/rating body {score: 1-5} → BookRatingStats {rating_count, rating_avg}.
 * Auth-gated mutation. Sets or updates the user's rating on the book.
 * Returns the updated aggregate stats (rating_count + rating_avg) so the
 * caller can refresh the display without a separate GET /ratings call.
 */
export async function rateBook(
  bookId: string,
  score: number
): Promise<BookRatingStats> {
  return apiPost<BookRatingStats>(`/books/${bookId}/rating`, { score });
}

/**
 * DELETE /books/:id/rating → 204 (idempotent).
 * Auth-gated mutation. Removes the user's rating on the book.
 */
export async function deleteMyRating(bookId: string): Promise<void> {
  return apiDelete<void>(`/books/${bookId}/rating`);
}
