"use client";

import { apiGet, apiPost, apiPatch, apiDelete } from "@/lib/api/client";
import { useAuthStore } from "@/stores/auth-store";
import { ensureCsrfToken } from "@/lib/api/csrf";
import { getFingerprint } from "@/lib/api/fingerprint";
import { buildApiUrl } from "@/lib/config";
import { compressImage } from "@/components/common/image-compress";
import type {
  ChapterResponse,
  CreateChapterRequest,
  UpdateChapterRequest,
  PaginatedResponse,
  ParagraphResponse,
  ParagraphType,
  CreateParagraphRequest,
  UpdateParagraphRequest,
  ChapterCommentResponse,
  CreateChapterCommentRequest,
  ParagraphCommentResponse,
  CreateParagraphCommentRequest,
} from "@/types/api";

export const QK_PARAGRAPH_COMMENTS = (paragraphId: string) =>
  ["paragraph-comments", paragraphId] as const;
export const QK_PARAGRAPH_COMMENT_COUNT = (paragraphId: string) =>
  ["paragraph-comment-count", paragraphId] as const;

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

export async function getParagraph(id: string): Promise<ParagraphResponse> {
  return apiGet<ParagraphResponse>(`/paragraphs/${id}`);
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
  body: UpdateChapterRequest
): Promise<ChapterResponse> {
  return apiPatch<ChapterResponse>(`/chapters/${id}`, body);
}

export async function deleteChapter(id: string): Promise<void> {
  return apiDelete<void>(`/chapters/${id}`);
}

export async function uploadChapterCover(
  id: string,
  file: File
): Promise<ChapterResponse> {
  const compressed = await compressImage(file);
  const formData = new FormData();
  formData.append("file", compressed);

  const csrf = await ensureCsrfToken();

  const url = buildApiUrl(`/chapters/${id}/cover`);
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
  if (body && body.data && body.data.id) return body.data as ChapterResponse;
  if (body && body.id) return body as ChapterResponse;
  throw new Error("Cover upload succeeded but response shape was unexpected");
}

export async function deleteChapterCover(id: string): Promise<ChapterResponse> {
  return apiDelete<ChapterResponse>(`/chapters/${id}/cover`);
}

export interface ChapterUpvoteCount {
  count: number;
}

export interface ChapterUpvoteStatus {
  upvoted: boolean;
}

export async function getChapterUpvotes(
  chapterId: string
): Promise<ChapterUpvoteCount> {
  return apiGet<ChapterUpvoteCount>(`/chapters/${chapterId}/upvotes`);
}

export async function hasUpvotedChapter(
  chapterId: string
): Promise<ChapterUpvoteStatus> {
  return apiGet<ChapterUpvoteStatus>(`/chapters/${chapterId}/upvote`);
}

export async function toggleChapterUpvote(
  chapterId: string
): Promise<ChapterUpvoteStatus | void> {
  return apiPost<ChapterUpvoteStatus | void>(`/chapters/${chapterId}/upvote`, {});
}

export async function listChapterComments(
  chapterId: string,
  page = 1,
  pageSize = 5
): Promise<PaginatedResponse<ChapterCommentResponse>> {
  return apiGet<PaginatedResponse<ChapterCommentResponse>>(
    `/chapters/${chapterId}/comments`,
    { query: { page, page_size: pageSize } }
  );
}

export async function listChapterReplies(
  chapterId: string,
  commentId: string,
  page = 1,
  pageSize = 10
): Promise<PaginatedResponse<ChapterCommentResponse>> {
  return apiGet<PaginatedResponse<ChapterCommentResponse>>(
    `/chapters/${chapterId}/comments/${commentId}/replies`,
    { query: { page, page_size: pageSize } }
  );
}

export async function createChapterComment(
  chapterId: string,
  body: CreateChapterCommentRequest
): Promise<ChapterCommentResponse> {
  return apiPost<ChapterCommentResponse>(`/chapters/${chapterId}/comments`, body);
}

export async function deleteChapterComment(
  chapterId: string,
  commentId: string
): Promise<void> {
  return apiDelete<void>(`/chapters/${chapterId}/comments/${commentId}`);
}

export async function createParagraph(
  chapterId: string,
  body: CreateParagraphRequest
): Promise<ParagraphResponse> {
  return apiPost<ParagraphResponse>(`/chapters/${chapterId}/paragraphs`, body);
}

export async function createParagraphsBulk(
  chapterId: string,
  items: CreateParagraphRequest[]
): Promise<ParagraphResponse[]> {
  return apiPost<ParagraphResponse[]>(`/chapters/${chapterId}/paragraphs/bulk`, {
    paragraphs: items,
  });
}

export async function updateParagraph(
  paragraphId: string,
  body: UpdateParagraphRequest
): Promise<ParagraphResponse> {
  return apiPatch<ParagraphResponse>(`/paragraphs/${paragraphId}`, body);
}

export async function deleteParagraph(paragraphId: string): Promise<void> {
  return apiDelete<void>(`/paragraphs/${paragraphId}`);
}

export async function createParagraphMedia(
  chapterId: string,
  file: File,
  order: number
): Promise<ParagraphResponse> {
  const compressed = await compressImage(file);
  const formData = new FormData();
  formData.append("file", compressed);
  formData.append("order", String(order));

  const csrf = await ensureCsrfToken();
  const url = buildApiUrl(`/chapters/${chapterId}/paragraphs/media`);
  const headers: Record<string, string> = { Accept: "application/json" };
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
    throw new Error(`Media upload failed (${res.status}): ${text.slice(0, 200)}`);
  }

  const body = await res.json().catch(() => null);
  if (body && body.data && body.data.id) return body.data as ParagraphResponse;
  if (body && body.id) return body as ParagraphResponse;
  throw new Error("Media upload succeeded but response shape was unexpected");
}

export async function updateParagraphMedia(
  paragraphId: string,
  file: File
): Promise<ParagraphResponse> {
  const compressed = await compressImage(file);
  const formData = new FormData();
  formData.append("file", compressed);

  const csrf = await ensureCsrfToken();
  const url = buildApiUrl(`/paragraphs/${paragraphId}/media`);
  const headers: Record<string, string> = { Accept: "application/json" };
  const token = useAuthStore.getState().accessToken;
  if (token) headers["Authorization"] = `Bearer ${token}`;
  if (csrf) headers["X-CSRF-Token"] = csrf;
  try {
    const fp = await getFingerprint();
    if (fp) headers["X-Fingerprint"] = fp;
  } catch { }

  const res = await fetch(url, {
    method: "PATCH",
    headers,
    credentials: "include",
    body: formData,
  });

  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`Media update failed (${res.status}): ${text.slice(0, 200)}`);
  }

  const body = await res.json().catch(() => null);
  if (body && body.data && body.data.id) return body.data as ParagraphResponse;
  if (body && body.id) return body as ParagraphResponse;
  throw new Error("Media update succeeded but response shape was unexpected");
}

// ── Paragraph Comments ─────────────────────────────────────────────────
export async function listParagraphComments(
  paragraphId: string,
  page = 1,
  pageSize = 10
): Promise<PaginatedResponse<ParagraphCommentResponse>> {
  return apiGet<PaginatedResponse<ParagraphCommentResponse>>(
    `/paragraphs/${paragraphId}/comments`,
    { query: { page, page_size: pageSize } }
  );
}

export async function createParagraphComment(
  paragraphId: string,
  body: CreateParagraphCommentRequest
): Promise<ParagraphCommentResponse> {
  return apiPost<ParagraphCommentResponse>(
    `/paragraphs/${paragraphId}/comments`,
    body
  );
}

export async function deleteParagraphComment(
  paragraphId: string,
  commentId: string
): Promise<void> {
  return apiDelete<void>(
    `/paragraphs/${paragraphId}/comments/${commentId}`
  );
}

// ── Reading progress ──────────────────────────────────────────────────────
export async function updateChapterProgress(
  chapterId: string,
  progress: number,
  options?: { keepalive?: boolean }
): Promise<void> {
  const csrf = await ensureCsrfToken();
  const url = buildApiUrl(`/chapters/${chapterId}/progress`);

  const headers: Record<string, string> = {
    Accept: "application/json",
    "Content-Type": "application/json",
  };
  const token = useAuthStore.getState().accessToken;
  if (token) headers["Authorization"] = `Bearer ${token}`;
  if (csrf) headers["X-CSRF-Token"] = csrf;
  try {
    const fp = await getFingerprint();
    if (fp) headers["X-Fingerprint"] = fp;
  } catch {}

  const fetchInit: RequestInit = {
    method: "POST",
    headers,
    credentials: "include",
    body: JSON.stringify({ progress }),
  };
  if (options?.keepalive) {
    fetchInit.keepalive = true;
  }

  const res = await fetch(url, fetchInit);

  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(
      `Chapter progress POST failed (${res.status}): ${text.slice(0, 200)}`
    );
  }
}
