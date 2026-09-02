"use client";

import { apiGet, apiPost, apiPatch, apiDelete } from "@/lib/api/client";
import { useAuthStore } from "@/stores/auth-store";
import { ensureCsrfToken } from "@/lib/api/csrf";
import { buildApiUrl } from "@/lib/config";
import type {
  ChapterResponse,
  CreateChapterRequest,
  UpdateChapterRequest,
  PaginatedResponse,
  ParagraphResponse,
} from "@/types/api";

/**
 * GET /books/:id/chapters?page=1&page_size=100
 *
 */
export async function listChaptersByBook(
  bookId: string,
  page = 1,
  pageSize = 100
): Promise<PaginatedResponse<ChapterResponse>> {
  const token = useAuthStore.getState().accessToken;
  return apiGet<PaginatedResponse<ChapterResponse>>(`/books/${bookId}/chapters`, {
    query: { page, page_size: pageSize },
  });
}

/** GET /chapters/:id → ChapterResponse. */
export async function getChapter(id: string): Promise<ChapterResponse> {
  return apiGet<ChapterResponse>(`/chapters/${id}`);
}

/**
 * GET /chapters/:id/paragraphs → ParagraphResponse[].
 *
 */
export async function getChapterParagraphs(
  chapterId: string
): Promise<ParagraphResponse[]> {
  const raw = await apiGet<
    ParagraphResponse[] | { items: ParagraphResponse[] } | null
  >(`/chapters/${chapterId}/paragraphs`);

  if (!raw) return [];

  const list = Array.isArray(raw) ? raw : raw.items ?? [];

  return [...list].sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
}

/**
 * POST /books/:id/chapters
 *
 */
export async function createChapter(
  bookId: string,
  body: CreateChapterRequest
): Promise<ChapterResponse> {
  return apiPost<ChapterResponse>(`/books/${bookId}/chapters`, body);
}

/** PATCH /chapters/:id → owner only. */
export async function updateChapter(
  id: string,
  body: UpdateChapterRequest
): Promise<ChapterResponse> {
  return apiPatch<ChapterResponse>(`/chapters/${id}`, body);
}

/** DELETE /chapters/:id → auth-gated. */
export async function deleteChapter(id: string): Promise<void> {
  return apiDelete<void>(`/chapters/${id}`);
}

/**
 * POST /chapters/:id/cover
 *
 */
export async function uploadChapterCover(
  id: string,
  file: File
): Promise<ChapterResponse> {
  const formData = new FormData();
  formData.append("file", file);

  const csrf = await ensureCsrfToken();

  const url = buildApiUrl(`/chapters/${id}/cover`);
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

  if (body && body.data && body.data.id) {
    return body.data as ChapterResponse;
  }

  if (body && body.id) {
    return body as ChapterResponse;
  }

  throw new Error("Cover upload succeeded but response shape was unexpected");
}

/** DELETE /chapters/:id/cover → clears cover_url. */
export async function deleteChapterCover(id: string): Promise<ChapterResponse> {
  return apiDelete<ChapterResponse>(`/chapters/${id}/cover`);
}

// ─── Chapter upvote ──────────────────────────────────────────────────────

/** Response from GET /chapters/:id/upvotes. */
export interface ChapterUpvoteCount {
  count: number;
}

/** Response from GET /chapters/:id/upvote. */
export interface ChapterUpvoteStatus {
  upvoted: boolean;
}

/** GET /chapters/:id/upvotes → total upvote count. */
export async function getChapterUpvotes(
  chapterId: string
): Promise<ChapterUpvoteCount> {
  return apiGet<ChapterUpvoteCount>(`/chapters/${chapterId}/upvotes`);
}

/** GET /chapters/:id/upvote → current user's upvote status. */
export async function hasUpvotedChapter(
  chapterId: string
): Promise<ChapterUpvoteStatus> {
  return apiGet<ChapterUpvoteStatus>(`/chapters/${chapterId}/upvote`);
}

/**
 * POST /chapters/:id/upvote → toggles the current user's upvote.
 */
export async function toggleChapterUpvote(
  chapterId: string
): Promise<ChapterUpvoteStatus | void> {
  return apiPost<ChapterUpvoteStatus | void>(
    `/chapters/${chapterId}/upvote`,
    {}
  );
}
