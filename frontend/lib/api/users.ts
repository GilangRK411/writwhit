"use client";

import { apiGet } from "@/lib/api/client";
import type {
  UserResponse,
  BookResponse,
  PaginatedResponse,
} from "@/types/api";

// ── Query keys ──────────────────────────────────────────────────────────
export const QK_USER = (username: string) => ["user", username] as const;
export const QK_USER_BOOKS = (username: string) =>
  ["user-books", username] as const;

// ── Types ───────────────────────────────────────────────────────────────
export interface UserProfileResponse extends UserResponse {
  bio?: string | null;
  avatar_url?: string | null;
  cover_url?: string | null;
  created_at?: string;
  updated_at?: string;
}

// ── API functions ───────────────────────────────────────────────────────
export async function getUserByUsername(
  username: string
): Promise<UserProfileResponse> {
  return apiGet<UserProfileResponse>(`/users/${username}`);
}

export async function getUserBooks(
  username: string,
  page = 1,
  pageSize = 50
): Promise<PaginatedResponse<BookResponse>> {
  return apiGet<PaginatedResponse<BookResponse>>(
    `/users/${username}/books`,
    { query: { page, page_size: pageSize } }
  );
}
