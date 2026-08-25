"use client";

import { apiGet, apiPost, apiPatch, apiDelete } from "@/lib/api/client";
import { buildApiUrl } from "@/lib/config";
import { useAuthStore } from "@/stores/auth-store";
import type { BookResponse, PaginatedResponse } from "@/types/api";

export interface ListBooksParams {
  page?: number;
  pageSize?: number;
  category?: string;
  tag?: string;
  q?: string;
}

/** PATCH /books/:id body — all fields optional (partial update). */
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
 *
 * Debug logging is included — check browser console (F12 → Console) for
 * [DEBUG] messages to see the raw response from the backend.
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
  // Debug: log the response so you can see if books have an `id` field.
  console.log("[DEBUG] listBooks response:", {
    total: result.total,
    itemCount: result.items?.length,
    firstBookId: result.items?.[0]?.id,
    firstBookKeys: result.items?.[0] ? Object.keys(result.items[0]) : [],
  });
  return result;
}

/** GET /books/:id → BookResponse. Throws ApiError if not found / unreachable. */
export async function getBook(id: string): Promise<BookResponse> {
  console.log("[DEBUG] getBook called with id:", JSON.stringify(id));
  const result = await apiGet<BookResponse>(`/books/${id}`);
  console.log("[DEBUG] getBook response:", {
    id: result.id,
    title: result.title,
    keys: Object.keys(result),
  });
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

  const url = buildApiUrl(`/books/${id}/cover`);
  const headers: Record<string, string> = {
    Accept: "application/json",
  };
  const token = useAuthStore.getState().accessToken;
  if (token) headers["Authorization"] = `Bearer ${token}`;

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
