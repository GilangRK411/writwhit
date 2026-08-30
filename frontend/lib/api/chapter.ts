"use client";

import { apiGet, apiPost, apiPatch, apiDelete } from "@/lib/api/client";
import { useAuthStore } from "@/stores/auth-store";
import type {
  ChapterResponse,
  CreateChapterRequest,
  PaginatedResponse,
  ParagraphResponse,
} from "@/types/api";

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

export async function getChapter(id: string): Promise<ChapterResponse> {
  return apiGet<ChapterResponse>(`/chapters/${id}`);
}

export async function getChapterParagraphs(
  chapterId: string
): Promise<ParagraphResponse[]> {
  const raw = await apiGet<ParagraphResponse[] | { items: ParagraphResponse[] } | null>(
    `/chapters/${chapterId}/paragraphs`
  );
  if (!raw) return [];
  const list = Array.isArray(raw) ? raw : raw.items ?? [];
  return [...list].sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
}

export async function createChapter(
  bookId: string,
  body: CreateChapterRequest
): Promise<ChapterResponse> {
  return apiPost<ChapterResponse>(`/books/${bookId}/chapters`, body);
}

export async function updateChapter(
  id: string,
  body: Partial<CreateChapterRequest>
): Promise<ChapterResponse> {
  return apiPatch<ChapterResponse>(`/chapters/${id}`, body);
}

export async function deleteChapter(id: string): Promise<void> {
  return apiDelete<void>(`/chapters/${id}`);
}
