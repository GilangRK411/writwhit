"use client";

import { apiGet, apiPost, apiPatch, apiDelete } from "@/lib/api/client";
import { buildApiUrl } from "@/lib/config";
import { ensureCsrfToken } from "@/lib/api/csrf";
import { getFingerprint } from "@/lib/api/fingerprint";
import { useAuthStore } from "@/stores/auth-store";
import { compressImage } from "@/components/common/image-compress";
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

/** POST /books body — creates a new book. Only title is required. */
export interface CreateBookPayload {
  title: string;
  description?: string;
  is_public?: boolean;
  language?: string;
  category_slugs?: string[];
  tags?: string[];
}

/** POST /books → BookResponse. Auth-gated. */
export async function createBook(
  payload: CreateBookPayload
): Promise<BookResponse> {
  return apiPost<BookResponse>("/books", payload);
}

/** GET /books → PaginatedResponse<BookResponse>. */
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

/** PATCH /books/:id body {title?, description?, cover_url?, category_slugs?, tags?, is_public?} → BookResponse. */
export async function updateBook(
  id: string,
  payload: UpdateBookPayload
): Promise<BookResponse> {
  return apiPatch<BookResponse>(`/books/${id}`, payload);
}

/** PATCH /books/:id/complete → BookResponse. */
export async function completeBook(id: string): Promise<BookResponse> {
  return apiPatch<BookResponse>(`/books/${id}/complete`, {});
}

/** PATCH /books/:id/adult-mode → BookResponse (owner-only). */
export async function setAdultMode(
  id: string,
  adultMode?: boolean
): Promise<BookResponse> {
  const body = adultMode === undefined ? {} : { adult_mode: adultMode };
  return apiPatch<BookResponse>(`/books/${id}/adult-mode`, body);
}

/** DELETE /books/:id/tags/:slug → BookResponse. */
export async function removeBookTag(
  id: string,
  slug: string
): Promise<BookResponse> {
  return apiDelete<BookResponse>(`/books/${id}/tags/${encodeURIComponent(slug)}`);
}

/** POST /books/:id/cover. */
export async function uploadBookCover(
  id: string,
  file: File
): Promise<BookResponse> {
  const compressed = await compressImage(file);
  const formData = new FormData();
  formData.append("file", compressed);

  const csrf = await ensureCsrfToken();

  const url = buildApiUrl(`/books/${id}/cover`);
  const headers: Record<string, string> = {
    Accept: "application/json",
  };
  const token = useAuthStore.getState().accessToken;
  if (token) headers["Authorization"] = `Bearer ${token}`;
  if (csrf) headers["X-CSRF-Token"] = csrf;
  try {
    const fp = await getFingerprint();
    if (fp) headers["X-Fingerprint"] = fp;
  } catch { }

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
  if (body && body.data && body.data.id) return body.data as BookResponse;
  if (body && body.id) return body as BookResponse;
  throw new Error("Cover upload succeeded but response shape was unexpected");
}

/** DELETE /books/:id/cover → BookResponse (with cover_url cleared). */
export async function deleteBookCover(id: string): Promise<BookResponse> {
  return apiDelete<BookResponse>(`/books/${id}/cover`);
}
