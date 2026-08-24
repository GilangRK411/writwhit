"use client";

import { apiGet } from "@/lib/api/client";
import type { ChapterResponse, PaginatedResponse } from "@/types/api";

/**
 * GET /books/:id/chapters?page=1&page_size=100 → PaginatedResponse<ChapterResponse>.
 * Public endpoint — no auth needed.
 * Throws ApiError on any failure (network, 4xx, 5xx).
 */
export async function listChaptersByBook(
  bookId: string,
  page = 1,
  pageSize = 100
): Promise<PaginatedResponse<ChapterResponse>> {
  return apiGet<PaginatedResponse<ChapterResponse>>(`/books/${bookId}/chapters`, {
    query: { page, page_size: pageSize },
  });
}

/**
 * GET /chapters/:id → ChapterResponse.
 * Public endpoint — no auth needed.
 * Throws ApiError if not found / unreachable.
 */
export async function getChapter(id: string): Promise<ChapterResponse> {
  return apiGet<ChapterResponse>(`/chapters/${id}`);
}
