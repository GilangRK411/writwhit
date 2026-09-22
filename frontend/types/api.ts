export interface UserResponse {
  id: string;
  username: string;
  email: string;
  display_name?: string | null;
  bio?: string | null;
  avatar_url?: string | null;
  location?: string | null;
  website?: string | null;
  cover_profile_url?: string | null;
  birth_date?: string | null;
  email_verified?: boolean;
  created_at?: string;
  updated_at?: string;
}

export interface FollowStatus {
  following: boolean;
}

export interface FollowUser {
  id: string;
  username: string;
  display_name?: string | null;
  avatar_url?: string | null;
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

export interface CategoryDetail {
  id: string;
  name: string;
  slug?: string;
  description?: string | null;
  color?: string | null;
  icon?: string | null;
  use_count?: number;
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
  author_name?: string;
  author_username?: string;
  author_picture?: string;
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

export interface CreateParagraphRequest {
  type: ParagraphType;
  content: string;
  order: number;
}

export interface UpdateParagraphRequest {
  content?: string;
  type?: ParagraphType | string;
  order?: number;
}

export interface EditableBlock {
  id?: string;             
  type: ParagraphType;
  content: string;
  order: number;
  isDirty: boolean;        
  isNew: boolean;         
  isDeleted: boolean;       
}

export interface BookCharacterResponse {
  id: string;
  book_id: string;
  name: string;
  description?: string | null;
  role?: string | null;
  moral_alignment?: string | null;
  photo_url?: string | null;
  created_at?: string;
  updated_at?: string;
}

export interface CreateBookCharacterRequest {
  name: string;
  description?: string;
  role?: string;
  moral_alignment?: string;
}

export interface UpdateBookCharacterRequest {
  name?: string;
  description?: string;
  role?: string;
  moral_alignment?: string;
}

export interface CommentUser {
  id: string;
  username: string;
  display_name: string;
  avatar_url: string;
}

export interface BookCommentResponse {
  id: string;
  book_id: string;
  parent_id?: string | null;
  depth?: number;
  user_id: string;
  user?: CommentUser;
  content: string;
  like_count?: number;
  has_liked?: boolean;
  created_at?: string;
  updated_at?: string;
}

export interface CreateBookCommentRequest {
  content: string;
  parent_id?: string | null;
}

export interface ChapterCommentResponse {
  id: string;
  chapter_id: string;
  parent_id?: string | null;
  depth?: number;
  user_id: string;
  user?: CommentUser;
  content: string;
  like_count?: number;
  has_liked?: boolean;
  created_at?: string;
  updated_at?: string;
}

export interface CreateChapterCommentRequest {
  content: string;
  parent_id?: string | null;
}

export interface ParagraphCommentResponse {
  id: string;
  paragraph_id: string;
  parent_id?: string | null;
  depth?: number;
  user_id: string;
  user?: CommentUser;
  content: string;
  like_count?: number;
  has_liked?: boolean;
  created_at?: string;
  updated_at?: string;
}

export interface CreateParagraphCommentRequest {
  content: string;
  parent_id?: string | null;
}

export type CheckpointLabel = "auto" | "manual" | "restore";

export interface CheckpointParagraphSnapshot {
  id: string;
  content: string;
  type: ParagraphType | string;
  order: number;
  word_count?: number;
}

export interface ChapterCheckpointResponse {
  id: string;
  chapter_id: string;
  label: CheckpointLabel | string;
  title: string;
  summary?: string | null;
  arc_id?: string | null;
  paragraphs_snapshot: CheckpointParagraphSnapshot[];
  word_count: number;
  paragraph_count: number;
  created_at: string;
}

export interface CreateCheckpointRequest {
  label?: CheckpointLabel;
}

export interface BookRatingStats {
  rating_count: number;
  rating_avg: number;
}

export interface BookMyRating {
  score: number;
}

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

export interface CreateArcRequest {
  book_id?: string;
  title: string;
  description?: string;
  color?: string;
  order?: number;
}

export interface CreateChapterRequest {
  book_id?: string;
  title: string;
  summary?: string;
  order?: number;
  arc_id?: string | null;
  status?: ChapterStatus | string;
}

export interface UpdateArcRequest {
  title?: string;
  description?: string | null;
  color?: string | null;
  order?: number;
}

export interface UpdateChapterRequest {
  title?: string;
  summary?: string | null;
  cover_url?: string | null;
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

export interface BookmarkFolder {
  id: string;
  name: string;
  bookmark_count: number;
  is_default?: boolean;
  created_at?: string;
  updated_at?: string;
}

export interface BookmarkFolderRef {
  folder_id: string;
  folder_name: string;
}

export interface BookmarkStatus {
  bookmarked: boolean;
  folders: BookmarkFolderRef[];
}

export interface Bookmark {
  id: string;
  book_id: string;
  folder_id: string;
  folder_name?: string;
  created_at?: string;
  book?: BookResponse;
}

export interface CreateBookmarkFolderPayload {
  name: string;
}

export interface RenameBookmarkFolderPayload {
  name: string;
}

export interface AddBookmarkPayload {
  folder_id?: string;
}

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

export interface ContinueReadingEntry {
  book_id: string;
  book_title: string;
  book_cover_url?: string | null;
  chapter_id: string;
  chapter_title: string;
  chapter_order: number;
  progress: number;
  completed: boolean;
  read_at?: string | null;
  completed_at?: string | null;
}