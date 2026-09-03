"use client";

import { apiGet, apiPost, apiDelete } from "@/lib/api/client";
import type { BookRatingStats, BookMyRating } from "@/types/api";

/** GET public aggregate rating stats for a book */
export async function getBookRatingStats(
  bookId: string
): Promise<BookRatingStats> {
  return apiGet<BookRatingStats>(`/books/${bookId}/ratings`);
}

/** GET current user's rating score. Auth-gated */
export async function getMyRating(bookId: string): Promise<BookMyRating> {
  return apiGet<BookMyRating>(`/books/${bookId}/rating`);
}

/** POST set or update user rating and return new aggregate stats. Auth-gated */
export async function rateBook(
  bookId: string,
  score: number
): Promise<BookRatingStats> {
  return apiPost<BookRatingStats>(`/books/${bookId}/rating`, { score });
}

/** DELETE current user's rating. Auth-gated */
export async function deleteMyRating(bookId: string): Promise<void> {
  return apiDelete<void>(`/books/${bookId}/rating`);
}