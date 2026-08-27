"use client";

import { apiGet, apiPost, apiDelete } from "@/lib/api/client";
import type {
  BookCommentResponse,
  CreateBookCommentRequest,
  PaginatedResponse,
} from "@/types/api";

/**
 * GET /books/:id/comments?page=1&page_size=100 → PaginatedResponse<BookCommentResponse>.
 * Public endpoint — lists top-level comments on a book.
 *
 * Throws ApiError on any failure (network, 4xx, 5xx).
 */
export async function listCommentsByBook(
  bookId: string,
  page = 1,
  pageSize = 20
): Promise<PaginatedResponse<BookCommentResponse>> {
  return apiGet<PaginatedResponse<BookCommentResponse>>(`/books/${bookId}/comments`, {
    query: { page, page_size: pageSize },
  });
}

/**
 * GET /books/:id/comments/:commentId/replies → PaginatedResponse<BookCommentResponse>.
 * Public endpoint — lists replies to a comment (chronological, oldest first).
 */
export async function listReplies(
  bookId: string,
  commentId: string,
  page = 1,
  pageSize = 20
): Promise<PaginatedResponse<BookCommentResponse>> {
  return apiGet<PaginatedResponse<BookCommentResponse>>(
    `/books/${bookId}/comments/${commentId}/replies`,
    { query: { page, page_size: pageSize } }
  );
}

/**
 * POST /books/:id/comments body {content, parent_id?} → BookCommentResponse (201).
 * Auth-gated mutation (requires Authorization: Bearer + CSRF).
 */
export async function createComment(
  bookId: string,
  body: CreateBookCommentRequest
): Promise<BookCommentResponse> {
  return apiPost<BookCommentResponse>(`/books/${bookId}/comments`, body);
}

/**
 * DELETE /books/:id/comments/:commentId → 204.
 * Auth-gated mutation. Owner only — backend checks user_id matches.
 */
export async function deleteComment(
  bookId: string,
  commentId: string
): Promise<void> {
  return apiDelete<void>(`/books/${bookId}/comments/${commentId}`);
}
