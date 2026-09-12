"use client";

import { apiGet, apiPost } from "@/lib/api/client";
import type {
  FollowStatus,
  FollowUser,
  PaginatedResponse,
} from "@/types/api";

// ── Query keys ──────────────────────────────────────────────────────────
export const QK_FOLLOW_STATUS = (username: string) =>
  ["follow-status", username] as const;
export const QK_FOLLOWERS = (username: string) =>
  ["followers", username] as const;
export const QK_FOLLOWING = (username: string) =>
  ["following", username] as const;

// ── API functions ───────────────────────────────────────────────────────
export async function getFollowStatus(
  username: string
): Promise<FollowStatus> {
  return apiGet<FollowStatus>(`/users/${username}/follow`);
}

export async function toggleFollow(
  username: string
): Promise<FollowStatus> {
  return apiPost<FollowStatus>(`/users/${username}/follow`, {});
}

export async function getFollowers(
  username: string,
  page = 1,
  pageSize = 20
): Promise<PaginatedResponse<FollowUser>> {
  return apiGet<PaginatedResponse<FollowUser>>(
    `/users/${username}/followers`,
    { query: { page, page_size: pageSize } }
  );
}

export async function getFollowing(
  username: string,
  page = 1,
  pageSize = 20
): Promise<PaginatedResponse<FollowUser>> {
  return apiGet<PaginatedResponse<FollowUser>>(
    `/users/${username}/following`,
    { query: { page, page_size: pageSize } }
  );
}
