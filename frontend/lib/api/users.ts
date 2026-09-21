"use client";

import { apiGet, apiPatch, apiDelete } from "@/lib/api/client";
import { buildApiUrl } from "@/lib/config";
import { ensureCsrfToken } from "@/lib/api/csrf";
import { getFingerprint } from "@/lib/api/fingerprint";
import { useAuthStore } from "@/stores/auth-store";
import { compressImage } from "@/components/common/image-compress";
import type {
  UserResponse,
  BookResponse,
  PaginatedResponse,
} from "@/types/api";

// ── Query keys ──────────────────────────────────────────────────────────
export const QK_USER = (username: string) => ["user", username] as const;
export const QK_USER_BOOKS = (username: string) =>
  ["user-books", username] as const;
export const QK_USER_PRIVACY = ["user", "privacy"] as const;

// ── Types ───────────────────────────────────────────────────────────────
export interface UserProfileResponse extends UserResponse {
  cover_profile_url?: string | null;
}

export interface UpdateUserProfilePayload {
  display_name?: string;
  bio?: string | null;
  location?: string | null;
  website?: string | null;
  username?: string;
  birth_date?: string | null;
}

// ── API functions ───────────────────────────────────────────────────────
export async function getMe(): Promise<UserProfileResponse> {
  return apiGet<UserProfileResponse>(`/users/me`);
}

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

export async function updateMyProfile(
  payload: UpdateUserProfilePayload
): Promise<UserResponse> {
  return apiPatch<UserResponse>(`/users/me`, payload);
}

export async function uploadAvatar(
  file: File
): Promise<UserResponse> {
  const formData = new FormData();
  formData.append("file", file);

  const csrf = await ensureCsrfToken();
  const url = buildApiUrl(`/users/me/avatar`);
  const headers: Record<string, string> = {
    Accept: "application/json",
  };
  const token = useAuthStore.getState().accessToken;
  if (token) headers["Authorization"] = `Bearer ${token}`;
  if (csrf) headers["X-CSRF-Token"] = csrf;
  try {
    const fp = await getFingerprint();
    if (fp) headers["X-Fingerprint"] = fp;
  } catch {}

  const res = await fetch(url, {
    method: "POST",
    headers,
    credentials: "include",
    body: formData,
  });

  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`Avatar upload failed (${res.status}): ${text.slice(0, 200)}`);
  }

  const body = await res.json().catch(() => null);
  if (body && body.data) return body.data as UserResponse;
  if (body) return body as UserResponse;
  return null as unknown as UserResponse;
}

export async function uploadCover(
  file: File
): Promise<UserResponse> {
  const compressed = await compressImage(file);
  const formData = new FormData();
  formData.append("file", compressed);

  const csrf = await ensureCsrfToken();
  const url = buildApiUrl(`/users/me/cover`);
  const headers: Record<string, string> = {
    Accept: "application/json",
  };
  const token = useAuthStore.getState().accessToken;
  if (token) headers["Authorization"] = `Bearer ${token}`;
  if (csrf) headers["X-CSRF-Token"] = csrf;
  try {
    const fp = await getFingerprint();
    if (fp) headers["X-Fingerprint"] = fp;
  } catch {}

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
  if (body && body.data) return body.data as UserResponse;
  if (body) return body as UserResponse;
  return null as unknown as UserResponse;
}

export async function deleteAvatar(): Promise<void> {
  return apiDelete<void>(`/users/me/avatar`);
}

export async function deleteCover(): Promise<void> {
  return apiDelete<void>(`/users/me/cover`);
}

export interface PrivacySettings {
  birth_date_private: boolean;
  location_private: boolean;
  website_private: boolean;
  bio_private: boolean;
  description_private: boolean;
  followers_count_private: boolean;
  followers_list_private: boolean;
  following_count_private: boolean;
  following_list_private: boolean;
}

export type PrivacyFieldKey = keyof PrivacySettings;

export const DEFAULT_PRIVACY: PrivacySettings = {
  birth_date_private: true,
  location_private: false,
  website_private: false,
  bio_private: false,
  description_private: false,
  followers_count_private: false,
  followers_list_private: false,
  following_count_private: false,
  following_list_private: false,
};

export async function getMyPrivacy(): Promise<PrivacySettings> {
  const data = await apiGet<Partial<PrivacySettings>>("/users/me/privacy");
  return { ...DEFAULT_PRIVACY, ...data };
}

export async function updateMyPrivacy(
  payload: Partial<PrivacySettings>
): Promise<PrivacySettings> {
  const data = await apiPatch<Partial<PrivacySettings>>(
    "/users/me/privacy",
    payload
  );
  return { ...DEFAULT_PRIVACY, ...data };
}
