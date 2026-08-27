"use client";

import { apiGet, apiPost, apiPatch, apiDelete } from "@/lib/api/client";
import { buildApiUrl } from "@/lib/config";
import { ensureCsrfToken } from "@/lib/api/csrf";
import { useAuthStore } from "@/stores/auth-store";
import type {
  BookCharacterResponse,
  CreateBookCharacterRequest,
  UpdateBookCharacterRequest,
} from "@/types/api";

/**
 * GET /books/:id/characters → BookCharacterResponse[].
 *
 * Bearer Token is sent when available. The backend returns characters
 * wrapped in `{items: [...]}` (see bookcharacter/handler.go:ListByBook) —
 * we normalize that to a bare array here.
 *
 * Throws ApiError on any failure (network, 4xx, 5xx).
 */
export async function listCharactersByBook(
  bookId: string
): Promise<BookCharacterResponse[]> {
  const data = await apiGet<BookCharacterResponse[] | { items: BookCharacterResponse[] } | null>(
    `/books/${bookId}/characters`
  );
  if (Array.isArray(data)) return data;
  if (data && Array.isArray(data.items)) return data.items;
  return [];
}

/**
 * POST /books/:id/characters body {name, description?, role?} → BookCharacterResponse (201).
 * Auth-gated mutation (requires Authorization: Bearer + CSRF).
 */
export async function createCharacter(
  bookId: string,
  body: CreateBookCharacterRequest
): Promise<BookCharacterResponse> {
  return apiPost<BookCharacterResponse>(`/books/${bookId}/characters`, body);
}

/**
 * PATCH /characters/:id body {name?, description?, role?} → BookCharacterResponse.
 * Auth-gated mutation.
 */
export async function updateCharacter(
  id: string,
  body: UpdateBookCharacterRequest
): Promise<BookCharacterResponse> {
  return apiPatch<BookCharacterResponse>(`/characters/${id}`, body);
}

/**
 * DELETE /characters/:id → 204.
 * Auth-gated mutation.
 */
export async function deleteCharacter(id: string): Promise<void> {
  return apiDelete<void>(`/characters/${id}`);
}

/**
 * POST /characters/:id/photo (multipart/form-data with "file" field) → {photo_url: "..."}.
 * Auth-gated mutation.
 *
 * Photo upload uses a separate fetch (not apiPost) because it sends
 * multipart/form-data, not JSON. We manually attach the Authorization
 * header + CSRF token.
 */
export async function uploadCharacterPhoto(
  id: string,
  file: File
): Promise<{ photo_url: string }> {
  const formData = new FormData();
  formData.append("file", file);

  // Ensure CSRF token — raw fetch bypasses apiPost's auto-injection.
  const csrf = await ensureCsrfToken();

  const url = buildApiUrl(`/characters/${id}/photo`);
  const headers: Record<string, string> = {
    Accept: "application/json",
  };

  // Auth header
  const token = useAuthStore.getState().accessToken;
  if (token) headers["Authorization"] = `Bearer ${token}`;
  if (csrf) headers["X-CSRF-Token"] = csrf;

  const res = await fetch(url, {
    method: "POST",
    headers,
    credentials: "include",
    body: formData,
    // Note: do NOT set Content-Type — the browser sets it automatically
    // with the correct multipart boundary for FormData.
  });

  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`Upload failed (${res.status}): ${text.slice(0, 200)}`);
  }

  const body = await res.json().catch(() => null);
  // Backend returns envelope {code, message, data: {photo_url}} — unwrap.
  if (body && body.data && typeof body.data.photo_url === "string") {
    return { photo_url: body.data.photo_url };
  }
  if (body && typeof body.photo_url === "string") {
    return { photo_url: body.photo_url };
  }
  throw new Error("Upload succeeded but response shape was unexpected");
}

/**
 * DELETE /characters/:id/photo → 204.
 * Auth-gated mutation.
 */
export async function deleteCharacterPhoto(id: string): Promise<void> {
  return apiDelete<void>(`/characters/${id}/photo`);
}
