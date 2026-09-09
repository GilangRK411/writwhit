"use client";

import { apiGet, apiPost } from "@/lib/api/client";
import type {
  ChapterCheckpointResponse,
  CreateCheckpointRequest,
  PaginatedResponse,
} from "@/types/api";
import { ApiError } from "@/types/api";

// ── Query keys ──────────────────────────────────────────────────────────
export const QK_CHECKPOINTS = (chapterId: string) =>
  ["chapter-checkpoints", chapterId] as const;
export const QK_CHECKPOINT_LATEST = (chapterId: string) =>
  ["chapter-checkpoint-latest", chapterId] as const;

/** GET /chapters/:id/checkpoints → paginated list (supports ?label= filter). */
export async function listChapterCheckpoints(
  chapterId: string,
  params: { page?: number; pageSize?: number; label?: string } = {}
): Promise<PaginatedResponse<ChapterCheckpointResponse>> {
  return apiGet<PaginatedResponse<ChapterCheckpointResponse>>(
    `/chapters/${chapterId}/checkpoints`,
    {
      query: {
        page: params.page ?? 1,
        page_size: params.pageSize ?? 15,
        label: params.label,
      },
    }
  );
}

/** GET /chapters/:id/checkpoints/latest → latest checkpoint or null (404 → null). */
export async function getLatestCheckpoint(
  chapterId: string
): Promise<ChapterCheckpointResponse | null> {
  try {
    return await apiGet<ChapterCheckpointResponse>(
      `/chapters/${chapterId}/checkpoints/latest`
    );
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) return null;
    throw err;
  }
}

/** GET /chapters/:id/checkpoints/:checkpointId → checkpoint detail. */
export async function getCheckpoint(
  chapterId: string,
  checkpointId: string
): Promise<ChapterCheckpointResponse> {
  return apiGet<ChapterCheckpointResponse>(
    `/chapters/${chapterId}/checkpoints/${checkpointId}`
  );
}

/** POST /chapters/:id/checkpoints → create checkpoint. */
export async function createCheckpoint(
  chapterId: string,
  body: CreateCheckpointRequest = {}
): Promise<ChapterCheckpointResponse> {
  return apiPost<ChapterCheckpointResponse>(
    `/chapters/${chapterId}/checkpoints`,
    body
  );
}

/** POST /chapters/:id/checkpoints/:checkpointId/restore → returns new "restore" checkpoint. */
export async function restoreCheckpoint(
  chapterId: string,
  checkpointId: string
): Promise<ChapterCheckpointResponse> {
  return apiPost<ChapterCheckpointResponse>(
    `/chapters/${chapterId}/checkpoints/${checkpointId}/restore`,
    {}
  );
}
