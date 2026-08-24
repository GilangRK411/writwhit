"use client";

import { apiGet } from "@/lib/api/client";
import type { BookResponse, PaginatedResponse } from "@/types/api";

export interface ListBooksParams {
  page?: number;
  pageSize?: number;
  category?: string;
  tag?: string;
  q?: string;
}

/**
 * GET /books → PaginatedResponse<BookResponse>.
 * Throws ApiError on any failure (network, 4xx, 5xx) — callers should
 * handle loading/error/empty states via TanStack Query.
 *
 */
export async function listBooks(
  page = 1,
  pageSize = 12,
  params: Omit<ListBooksParams, "page" | "pageSize"> = {}
): Promise<PaginatedResponse<BookResponse>> {
  const result = await apiGet<PaginatedResponse<BookResponse>>("/books", {
    query: {
      page,
      page_size: pageSize,
      category: params.category,
      tag: params.tag,
      q: params.q,
    },
  });
  return result;
}

/** GET /books/:id → BookResponse. Throws ApiError if not found / unreachable. */
export async function getBook(id: string): Promise<BookResponse> {
  const result = await apiGet<BookResponse>(`/books/${id}`);
  return result;
}
