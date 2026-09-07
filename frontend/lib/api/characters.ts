"use client";

import { apiGet, apiPost, apiPatch, apiDelete } from "@/lib/api/client";
import { buildApiUrl } from "@/lib/config";
import { ensureCsrfToken } from "@/lib/api/csrf";
import { getFingerprint } from "@/lib/api/fingerprint";
import { useAuthStore } from "@/stores/auth-store";
import type {
  BookCharacterResponse,
  CreateBookCharacterRequest,
  UpdateBookCharacterRequest,
} from "@/types/api";

/** GET /books/:id/characters → BookCharacterResponse[]. Normalizes wrapper. */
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

/** POST /books/:id/characters → BookCharacterResponse (201). Auth-gated. */
export async function createCharacter(
  bookId: string,
  body: CreateBookCharacterRequest
): Promise<BookCharacterResponse> {
  return apiPost<BookCharacterResponse>(`/books/${bookId}/characters`, body);
}

/** PATCH /characters/:id → BookCharacterResponse. Auth-gated. */
export async function updateCharacter(
  id: string,
  body: UpdateBookCharacterRequest
): Promise<BookCharacterResponse> {
  return apiPatch<BookCharacterResponse>(`/characters/${id}`, body);
}

/** DELETE /characters/:id → 204. Auth-gated. */
export async function deleteCharacter(id: string): Promise<void> {
  return apiDelete<void>(`/characters/${id}`);
}

/** POST /characters/:id/photo (multipart/form-data) → {photo_url: string}. Auth-gated. */
export async function uploadCharacterPhoto(
  id: string,
  file: File
): Promise<{ photo_url: string }> {
  const formData = new FormData();
  formData.append("file", file);
  
  const csrf = await ensureCsrfToken();

  const url = buildApiUrl(`/characters/${id}/photo`);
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
    throw new Error(`Upload failed (${res.status}): ${text.slice(0, 200)}`);
  }

  const body = await res.json().catch(() => null);

  if (body && body.data && typeof body.data.photo_url === "string") {
    return { photo_url: body.data.photo_url };
  }
  if (body && typeof body.photo_url === "string") {
    return { photo_url: body.photo_url };
  }
  throw new Error("Upload succeeded but response shape was unexpected");
}

/** DELETE /characters/:id/photo → 204. Auth-gated. */
export async function deleteCharacterPhoto(id: string): Promise<void> {
  return apiDelete<void>(`/characters/${id}/photo`);
}