"use client";

import { apiGet, apiPost, apiPatch, apiDelete } from "@/lib/api/client";
import type {
  ArcResponse,
  CreateArcRequest,
  UpdateArcRequest,
} from "@/types/api";

/**
 * GET /books/:id/arcs → ArcResponse[].
 * Public endpoint — no auth needed.
 *
 * NOTE: The Go backend (arc/handler.go:83) returns the arcs wrapped in an
 * `items` object: `{code, message, data: {items: [...]}}`. After the client
 * unwraps the outer envelope, `data` is `{items: [...]}`. We normalize that
 * to a plain array here so callers get `ArcResponse[]` directly.
 *
 * Throws ApiError on any failure (network, 4xx, 5xx).
 */
export async function listArcsByBook(bookId: string): Promise<ArcResponse[]> {
  const data = await apiGet<ArcResponse[] | { items: ArcResponse[] } | null>(`/books/${bookId}/arcs`);
  // Normalize: backend wraps arcs in {items: [...]} — unwrap here.
  if (Array.isArray(data)) return data;
  if (data && Array.isArray(data.items)) return data.items;
  return [];
}

/** GET /arcs/:id → ArcResponse. Public. Throws ApiError if not found / unreachable. */
export async function getArc(id: string): Promise<ArcResponse> {
  return apiGet<ArcResponse>(`/arcs/${id}`);
}

/**
 * POST /books/:id/arcs body {title, description?, color?, order?} → ArcResponse (201).
 * Auth-gated mutation (requires Authorization: Bearer + CSRF).
 */
export async function createArc(
  bookId: string,
  body: CreateArcRequest
): Promise<ArcResponse> {
  return apiPost<ArcResponse>(`/books/${bookId}/arcs`, body);
}

/**
 * PATCH /arcs/:id body {title?, description?, color?, order?} → ArcResponse.
 * Auth-gated mutation.
 */
export async function updateArc(
  id: string,
  body: UpdateArcRequest
): Promise<ArcResponse> {
  return apiPatch<ArcResponse>(`/arcs/${id}`, body);
}

/**
 * DELETE /arcs/:id → 204.
 * Auth-gated mutation.
 */
export async function deleteArc(id: string): Promise<void> {
  return apiDelete<void>(`/arcs/${id}`);
}
