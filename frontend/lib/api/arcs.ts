"use client";

import { apiGet, apiPost, apiPatch, apiDelete } from "@/lib/api/client";
import type {
  ArcResponse,
  CreateArcRequest,
  UpdateArcRequest,
} from "@/types/api";

/** GET /books/:id/arcs */
export async function listArcsByBook(bookId: string): Promise<ArcResponse[]> {
  const data = await apiGet<ArcResponse[] | { items: ArcResponse[] } | null>(
    `/books/${bookId}/arcs`
  );

  if (Array.isArray(data)) return data;
  if (data && Array.isArray(data.items)) return data.items;
  return [];
}

/** GET /arcs/:id */
export async function getArc(id: string): Promise<ArcResponse> {
  return apiGet<ArcResponse>(`/arcs/${id}`);
}

/** POST /books/:id/arcs */
export async function createArc(
  bookId: string,
  body: CreateArcRequest
): Promise<ArcResponse> {
  return apiPost<ArcResponse>(`/books/${bookId}/arcs`, body);
}

/** PATCH /arcs/:id */
export async function updateArc(
  id: string,
  body: UpdateArcRequest
): Promise<ArcResponse> {
  return apiPatch<ArcResponse>(`/arcs/${id}`, body);
}

/** DELETE /arcs/:id */
export async function deleteArc(id: string): Promise<void> {
  return apiDelete<void>(`/arcs/${id}`);
}
