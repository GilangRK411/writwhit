"use client";

import { apiGet, apiPost, apiPatch, apiDelete } from "@/lib/api/client";
import { buildApiUrl } from "@/lib/config";
import { ensureCsrfToken } from "@/lib/api/csrf";
import { useAuthStore } from "@/stores/auth-store";
import type { BookResponse, PaginatedResponse } from "@/types/api";

export interface ListBooksParams {
  page?: number;
  pageSize?: number;
  category?: string;
  tag?: string;
  q?: string;
}

/** PATCH /books/:id body — all fields optional (partial update).
 *
 * NOTE: `is_completed` is NOT included here — use the separate
 * PATCH /books/:id/complete endpoint to toggle book status. */
export interface UpdateBookPayload {
  title?: string;
  description?: string;
  cover_url?: string;
  category_slugs?: string[];
  tags?: string[];
  is_public?: boolean;
}

/**
 * GET /books → PaginatedResponse<BookResponse>.
 * Throws ApiError on any failure (network, 4xx, 5xx) — callers should
 * handle loading/error/empty states via TanStack Query.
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

/**
 * PATCH /books/:id body {title?, description?, cover_url?, category_slugs?, tags?, is_public?} → BookResponse.
 * Auth-gated mutation (requires Authorization: Bearer + CSRF).
 * Only fields you pass will be updated — omitted fields are left untouched.
 */
export async function updateBook(
  id: string,
  payload: UpdateBookPayload
): Promise<BookResponse> {
  return apiPatch<BookResponse>(`/books/${id}`, payload);
}

/**
 * PATCH /books/:id/complete → BookResponse.
 * Toggles the book's completion status (is_completed).
 * Auth-gated mutation (requires Authorization: Bearer + CSRF).
 *
 * NOTE: This is a SEPARATE endpoint from PATCH /books/:id — the regular
 * update endpoint does NOT accept is_completed. Use this endpoint to
 * change the book's status between ongoing and completed.
 */
export async function completeBook(id: string): Promise<BookResponse> {
  return apiPatch<BookResponse>(`/books/${id}/complete`, {});
}

/**
 * DELETE /books/:id/tags/:slug → BookResponse.
 * Removes a single tag from a book by slug.
 * Auth-gated mutation (requires Authorization: Bearer + CSRF).
 */
export async function removeBookTag(
  id: string,
  slug: string
): Promise<BookResponse> {
  return apiDelete<BookResponse>(`/books/${id}/tags/${encodeURIComponent(slug)}`);
}

/**
 * POST /books/:id/cover (multipart/form-data "file" field) → BookResponse (with updated cover_url).
 * Auth-gated mutation.
 *
 * Uses raw fetch (not apiPost) because it sends multipart/form-data, not JSON.
 * Manually attaches Authorization + CSRF headers.
 */
export async function uploadBookCover(
  id: string,
  file: File
): Promise<BookResponse> {
  const formData = new FormData();
  formData.append("file", file);

  // Ensure we have a CSRF token — the raw fetch below bypasses apiPost
  // which would normally auto-inject the X-CSRF-Token header. Since this
  // is a POST (unsafe method), the backend's CSRF middleware requires it.
  const csrf = await ensureCsrfToken();

  const url = buildApiUrl(`/books/${id}/cover`);
  const headers: Record<string, string> = {
    Accept: "application/json",
  };
  const token = useAuthStore.getState().accessToken;
  if (token) headers["Authorization"] = `Bearer ${token}`;
  if (csrf) headers["X-CSRF-Token"] = csrf;

  const res = await fetch(url, {
    method: "POST",
    headers,
    credentials: "include",
    body: formData,
  });

  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`Cover upload failed (${res.status}): ${text.slice(0, 200)}`);
  }

  const body = await res.json().catch(() => null);
  // Backend returns envelope {code, message, data: BookResponse} — unwrap.
  if (body && body.data && body.data.id) return body.data as BookResponse;
  if (body && body.id) return body as BookResponse;
  throw new Error("Cover upload succeeded but response shape was unexpected");
}

/**
 * DELETE /books/:id/cover → BookResponse (with cover_url cleared).
 * Auth-gated mutation.
 */
export async function deleteBookCover(id: string): Promise<BookResponse> {
  return apiDelete<BookResponse>(`/books/${id}/cover`);
}
