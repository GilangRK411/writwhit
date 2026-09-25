"use client";

import { apiGet, apiPatch, apiPost, apiDelete } from "@/lib/api/client";
import { buildApiUrl } from "@/lib/config";
import { ensureCsrfToken } from "@/lib/api/csrf";
import { getFingerprint } from "@/lib/api/fingerprint";
import { useAuthStore } from "@/stores/auth-store";
import { compressImage } from "@/components/common/image-compress";
import type {
  UserResponse,
  BookResponse,
  PaginatedResponse,
  ContinueReadingEntry,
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

// ── Privacy settings ──────────────────────────────────────────────────────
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
  birth_date_private: false,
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

// ── Continue Reading ──────────────────────────────────────────────────────
export const QK_USER_CONTINUE = ["user", "continue"] as const;

function normalizeContinueEntry(raw: unknown): ContinueReadingEntry | null {
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as Record<string, unknown>;

  const bookId = pickStr(obj.book_id ?? obj.bookId);
  const chapterId = pickStr(obj.chapter_id ?? obj.chapterId);
  if (!bookId || !chapterId) return null;

  return {
    book_id: bookId,
    book_title: pickStr(obj.book_title ?? obj.bookTitle) || "Untitled",
    book_cover_url: pickStrOrNull(obj.book_cover_url ?? obj.bookCoverUrl ?? obj.cover_url),
    chapter_id: chapterId,
    chapter_title: pickStr(obj.chapter_title ?? obj.chapterTitle) || "Untitled",
    chapter_order: Number(obj.chapter_order ?? obj.chapterOrder) || 0,
    progress: Math.max(0, Math.min(100, Number(obj.progress) || 0)),
    completed: obj.completed === true || Number(obj.progress) >= 100,
    read_at: pickStrOrNull(obj.read_at ?? obj.readAt),
    completed_at: pickStrOrNull(obj.completed_at ?? obj.completedAt),
  };
}

function pickStr(v: unknown): string {
  if (v === null || v === undefined) return "";
  if (typeof v === "string") return v;
  if (typeof v === "number" || typeof v === "boolean") return String(v);
  return "";
}
function pickStrOrNull(v: unknown): string | null {
  if (v === null || v === undefined) return null;
  if (typeof v === "string") return v || null;
  if (typeof v === "number" || typeof v === "boolean") return String(v);
  return null;
}

export async function getContinueReading(): Promise<ContinueReadingEntry[]> {
  const csrf = await ensureCsrfToken();
  const url = buildApiUrl("/users/me/continue-reading", { limit: 10 });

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

  const fetchRes = await fetch(url, {
    method: "GET",
    headers,
    credentials: "include",
  });

  if (!fetchRes.ok) {
    const text = await fetchRes.text().catch(() => "");
    throw new Error(
      `Continue-reading fetch failed (${fetchRes.status}): ${text.slice(0, 200)}`
    );
  }

  const raw = await fetchRes.json().catch(() => null);

  let payload: unknown = raw;
  if (payload && typeof payload === "object") {
    const obj = payload as Record<string, unknown>;
    if (obj.data && typeof obj.data === "object") payload = obj.data;
  }

  let arr: unknown[] | null = null;
  if (Array.isArray(payload)) {
    arr = payload;
  } else if (payload && typeof payload === "object") {
    const obj = payload as Record<string, unknown>;
    arr =
      (Array.isArray(obj.entries) ? obj.entries : null) ??
      (Array.isArray(obj.items) ? obj.items : null) ??
      (Array.isArray(obj.list) ? obj.list : null) ??
      (Array.isArray(obj.data) ? obj.data : null);
  }

  if (!arr) return [];
  return arr
    .map(normalizeContinueEntry)
    .filter((e): e is ContinueReadingEntry => e !== null);
}

// ── Content Preferences (tags + categories + adult content) ──────────────
export interface PreferenceItem {
  id: string;
  slug: string;
  name: string;
}

export interface UserPreferences {
  tags: PreferenceItem[];
  categories: PreferenceItem[];
}

export interface ContentPreferences {
  adult_content_enabled: boolean;
  is_adult: boolean;
  can_enable: boolean;
}

export const QK_USER_PREFERENCES = ["user", "preferences"] as const;
export const QK_CONTENT_PREFERENCES = ["user", "content-preferences"] as const;

function normalizePrefItem(raw: unknown): PreferenceItem | null {
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as Record<string, unknown>;
  const slug = pickStr(obj.slug ?? obj.id);
  const name = pickStr(obj.name ?? obj.slug ?? obj.id);
  const id = pickStr(obj.id ?? obj.slug);
  if (!slug) return null;
  return { id: id || slug, slug, name };
}

export async function getUserPreferences(): Promise<UserPreferences> {
  const res = await apiGet<unknown>("/users/me/preferences");
  if (!res || typeof res !== "object") return { tags: [], categories: [] };
  const obj = res as Record<string, unknown>;
  const tags = Array.isArray(obj.tags)
    ? obj.tags.map(normalizePrefItem).filter((t): t is PreferenceItem => t !== null)
    : [];
  const categories = Array.isArray(obj.categories)
    ? obj.categories.map(normalizePrefItem).filter((c): c is PreferenceItem => c !== null)
    : [];
  return { tags, categories };
}

export async function updateUserPreferences(payload: {
  tags: string[];
  categories: string[];
}): Promise<UserPreferences> {
  const res = await apiPost<unknown>("/users/me/preferences", payload);
  if (!res || typeof res !== "object") return { tags: [], categories: [] };
  const obj = res as Record<string, unknown>;
  const tags = Array.isArray(obj.tags)
    ? obj.tags.map(normalizePrefItem).filter((t): t is PreferenceItem => t !== null)
    : [];
  const categories = Array.isArray(obj.categories)
    ? obj.categories.map(normalizePrefItem).filter((c): c is PreferenceItem => c !== null)
    : [];
  return { tags, categories };
}

export async function deleteUserPreferences(): Promise<void> {
  return apiDelete<void>("/users/me/preferences");
}

export async function getContentPreferences(): Promise<ContentPreferences> {
  const res = await apiGet<unknown>("/users/me/content-preferences");
  if (!res || typeof res !== "object") {
    return { adult_content_enabled: false, is_adult: false, can_enable: false };
  }
  const obj = res as Record<string, unknown>;
  return {
    adult_content_enabled: obj.adult_content_enabled === true,
    is_adult: obj.is_adult === true,
    can_enable: obj.can_enable === true,
  };
}

export async function updateContentPreferences(payload: {
  adult_content_enabled: boolean;
}): Promise<ContentPreferences> {
  const res = await apiPatch<unknown>("/users/me/content-preferences", payload);
  if (!res || typeof res !== "object") {
    return { adult_content_enabled: payload.adult_content_enabled, is_adult: false, can_enable: false };
  }
  const obj = res as Record<string, unknown>;
  return {
    adult_content_enabled: obj.adult_content_enabled === true,
    is_adult: obj.is_adult === true,
    can_enable: obj.can_enable === true,
  };
}