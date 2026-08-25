"use client";

import { apiGet, apiPost, apiPatch, apiDelete } from "@/lib/api/client";
import { useAuthStore } from "@/stores/auth-store";
import type {
  ChapterResponse,
  CreateChapterRequest,
  PaginatedResponse,
} from "@/types/api";

/**
 * GET /books/:id/chapters?page=1&page_size=100 → PaginatedResponse<ChapterResponse>.
 *
 * Bearer Token (access token) is ALWAYS sent when available — the client
 * wrapper (apiGet) auto-injects the Authorization header from the auth store.
 *
 * Backend behavior depends on the Bearer token:
 * - If token belongs to the book's author: response includes draft +
 *   published + archived chapters.
 * - If token is absent OR belongs to a non-author: response includes
 *   published chapters only.
 *
 * The frontend does NOT filter by status — it renders whatever the backend
 * returns. The backend is the source of truth for which chapters are
 * visible to the current user.
 *
 * Throws ApiError on any failure (network, 4xx, 5xx).
 */
export async function listChaptersByBook(
  bookId: string,
  page = 1,
  pageSize = 100
): Promise<PaginatedResponse<ChapterResponse>> {
  // Debug: log whether a Bearer token will be sent.
  const token = useAuthStore.getState().accessToken;
  console.log("[DEBUG] listChaptersByBook:", {
    bookId,
    hasBearerToken: Boolean(token),
    tokenPreview: token ? `${token.slice(0, 12)}...` : "(none)",
  });
  return apiGet<PaginatedResponse<ChapterResponse>>(`/books/${bookId}/chapters`, {
    query: { page, page_size: pageSize },
  });
}

/**
 * GET /chapters/:id → ChapterResponse.
 * Bearer Token is sent when available (author can see their own draft/
 * archived chapters via this endpoint too).
 * Throws ApiError if not found / unreachable.
 */
export async function getChapter(id: string): Promise<ChapterResponse> {
  return apiGet<ChapterResponse>(`/chapters/${id}`);
}

/**
 * POST /books/:id/chapters body {title, summary?, order?, arc_id?} → ChapterResponse (201).
 * `arc_id` is OPTIONAL — chapter can exist outside any arc (standalone).
 * Auth-gated mutation (requires Authorization: Bearer + CSRF).
 */
export async function createChapter(
  bookId: string,
  body: CreateChapterRequest
): Promise<ChapterResponse> {
  return apiPost<ChapterResponse>(`/books/${bookId}/chapters`, body);
}

/**
 * PATCH /chapters/:id body {title?, summary?, order?, arc_id?, status?} → ChapterResponse.
 * Auth-gated mutation.
 */
export async function updateChapter(
  id: string,
  body: Partial<CreateChapterRequest>
): Promise<ChapterResponse> {
  return apiPatch<ChapterResponse>(`/chapters/${id}`, body);
}

/**
 * DELETE /chapters/:id → 204.
 * Auth-gated mutation.
 */
export async function deleteChapter(id: string): Promise<void> {
  return apiDelete<void>(`/chapters/${id}`);
}
