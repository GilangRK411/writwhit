"use client";

import { apiGet, apiPost, apiDelete } from "@/lib/api/client";
import { useAuthStore } from "@/stores/auth-store";

/** Response from GET /books/:id/likes — total like count. */
export interface BookLikeCount {
  count: number;
}

/** Response from GET /books/:id/like — whether the current user has liked. */
export interface BookLikeStatus {
  liked: boolean;
}

/**
 * GET /books/:id/likes → { count: number }.
 * Public endpoint — returns the total number of likes on a book.
 */
export async function getBookLikes(bookId: string): Promise<BookLikeCount> {
  return apiGet<BookLikeCount>(`/books/${bookId}/likes`);
}

/**
 * GET /books/:id/like → { liked: boolean }.
 * Auth-gated — returns whether the current user has liked this book.
 */
export async function hasLikedBook(bookId: string): Promise<BookLikeStatus> {
  return apiGet<BookLikeStatus>(`/books/${bookId}/like`);
}

/**
 * POST /books/:id/like → 201.
 * Auth-gated — adds a like from the current user to the book.
 */
export async function likeBook(bookId: string): Promise<void> {
  await apiPost<void>(`/books/${bookId}/like`, {});
}

/**
 * DELETE /books/:id/like → 204.
 * Auth-gated — removes the current user's like from the book.
 */
export async function unlikeBook(bookId: string): Promise<void> {
  await apiDelete<void>(`/books/${bookId}/like`);
}
