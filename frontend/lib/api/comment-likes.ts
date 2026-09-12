"use client";

import { apiGet, apiPost } from "@/lib/api/client";

// ── Types ───────────────────────────────────────────────────────────────

export interface CommentLikeStatus {
  liked: boolean;
  count: number;
}

export type CommentScope = "book" | "chapter" | "paragraph";

// ── API functions ───────────────────────────────────────────────────────
export async function getCommentLikeStatus(
  scope: CommentScope,
  scopeId: string,
  commentId: string
): Promise<CommentLikeStatus> {
  return apiGet<CommentLikeStatus>(
    `/${scope}s/${scopeId}/comments/${commentId}/like`
  );
}

export async function toggleCommentLike(
  scope: CommentScope,
  scopeId: string,
  commentId: string
): Promise<CommentLikeStatus> {
  return apiPost<CommentLikeStatus>(
    `/${scope}s/${scopeId}/comments/${commentId}/like`,
    {}
  );
}
