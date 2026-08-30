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
  language?: string;
  user_id?: string;
  author_id?: string;
  author_name?: string;
  author_username?: string;
  categories?: CategorySummary[] | string[];
  tags?: TagSummary[] | string[];
  is_public?: boolean;
  is_completed?: boolean;
  is_featured?: boolean;
  adult_mode?: boolean;
  chapter_count?: number;
  word_count?: number;
  follower_count?: number;
  like_count?: number;
  view_count?: number;
  rating_avg?: number;
  rating_count?: number;
  comment_count?: number;
  status?: string;
  created_at?: string;
  updated_at?: string;
}

export type ChapterStatus = "draft" | "published" | "archived";

export interface ChapterResponse {
  id: string;
  book_id: string;
  title: string;
  summary?: string | null;
  cover_url?: string | null;
  arc_id?: string | null;
  status?: ChapterStatus | string;
  order: number;
  word_count?: number;
  upvote_count?: number;
  published_at?: string | null;
  created_at?: string;
  updated_at?: string;
}

export type ParagraphType =
  | "narration"
  | "dialogue"
  | "action"
  | "scene_break"
  | "note"
  | "image";

export interface ParagraphResponse {
  id: string;
  chapter_id: string;
  order: number;
  type: ParagraphType | string;
  content: string;
  created_at?: string;
  updated_at?: string;
}

/** A book's main character (e.g. "Aria Stark — Protagonist"). */
export interface BookCharacterResponse {
  id: string;
  book_id: string;
  name: string;
  description?: string | null;
  role?: string | null;
  photo_url?: string | null;
  created_at?: string;
  updated_at?: string;
}

export interface CreateBookCharacterRequest {
  name: string;
  description?: string;
  role?: string;
}

export interface UpdateBookCharacterRequest {
  name?: string;
  description?: string;
  role?: string;
}

/** A top-level or reply comment on a book. */
export interface BookCommentResponse {
  id: string;
  book_id: string;
  parent_id?: string | null;
  depth?: number;
  user_id: string;
  content: string;
  created_at?: string;
  updated_at?: string;
}

/** Body of POST /books/:id/comments. */
export interface CreateBookCommentRequest {
  content: string;
  parent_id?: string | null;
}

/** Response shape of GET /books/:id/ratings (public). */
export interface BookRatingStats {
  rating_count: number;
  rating_avg: number;
}

/** Response shape of GET /books/:id/rating (my rating). */
export interface BookMyRating {
  score: number;
}

/**
 * Story Arc (a grouping layer over chapters — an authoring tool, not a reader
 * concept). Mirrors Go dto.book.go ArcResponse.
 */
export interface ArcResponse {
  id: string;
  book_id: string;
  title: string;
  description?: string | null;
  color?: string | null; 
  order: number;
  chapter_count?: number;
  created_at?: string;
  updated_at?: string;
}

/** POST /books/:id/arcs — body shape (book_id is overridden by URL path param). */
export interface CreateArcRequest {
  book_id?: string;
  title: string; 
  description?: string; 
  color?: string; 
  order?: number;
}

/** POST /books/:id/chapters — body shape (book_id is overridden by URL path param). */
export interface CreateChapterRequest {
  book_id?: string;
  title: string; 
  summary?: string; 
  order?: number;
  arc_id?: string | null;
  status?: ChapterStatus | string;
}

/** PATCH /arcs/:id — all fields optional (partial update). */
export interface UpdateArcRequest {
  title?: string;
  description?: string | null;
  color?: string | null;
  order?: number;
}

/** PATCH /chapters/:id — all fields optional (partial update). */
export interface UpdateChapterRequest {
  title?: string;
  summary?: string | null;
  order?: number;
  arc_id?: string | null;
  status?: ChapterStatus | string;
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
