/**
 * Mirror of the Go backend DTOs.
 * These shapes match the JSON returned by the WritWhit backend
 * (after the response envelope `data` field is unwrapped).
 */

export interface UserResponse {
  id: string;
  username: string;
  email: string;
  display_name?: string | null;
  bio?: string | null;
  avatar_url?: string | null;
  created_at?: string;
  updated_at?: string;
}

export interface AuthResponse {
  access_token: string;
  refresh_token?: string;
  expires_in?: number;
  user: UserResponse;
}

export interface CategorySummary {
  id: string;
  name: string;
  slug?: string;
  book_count?: number;
}

export interface TagSummary {
  id: string;
  name: string;
  slug?: string;
  book_count?: number;
}

export interface BookResponse {
  id: string;
  title: string;
  description?: string | null;
  cover_url?: string | null;
  cover_gradient?: string | null;
  author_id?: string;
  author_name?: string;
  author_username?: string;
  categories?: CategorySummary[] | string[];
  tags?: TagSummary[] | string[];
  like_count?: number;
  view_count?: number;
  rating_avg?: number;
  rating_count?: number;
  chapter_count?: number;
  is_completed?: boolean;
  is_featured?: boolean;
  created_at?: string;
  updated_at?: string;
}

export interface PaginatedResponse<T> {
  items: T[];
  total: number;
  page: number;
  page_size: number;
  total_pages: number;
}

export interface Response<T> {
  code: number;
  message: string;
  data: T;
  timestamp?: string;
}

export interface ErrorResponse {
  code: number;
  message: string;
  data?: unknown;
  timestamp?: string;
}

/** Normalized API error thrown by the client wrapper. */
export class ApiError extends Error {
  code: number;
  status?: number;
  details?: unknown;

  constructor(message: string, code: number, opts?: { status?: number; details?: unknown }) {
    super(message);
    this.name = "ApiError";
    this.code = code;
    if (opts?.status !== undefined) this.status = opts.status;
    if (opts?.details !== undefined) this.details = opts.details;
  }
}
