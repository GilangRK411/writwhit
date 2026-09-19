"use client";

import { apiGet, apiPost, apiPatch, apiDelete } from "@/lib/api/client";
import type {
  Bookmark,
  BookmarkFolder,
  BookmarkFolderRef,
  BookmarkStatus,
  BookResponse,
  AddBookmarkPayload,
  CreateBookmarkFolderPayload,
  RenameBookmarkFolderPayload,
  PaginatedResponse,
} from "@/types/api";

export const QK_BOOKMARK_FOLDERS = ["bookmarks", "folders"] as const;

export const QK_BOOKMARK_STATUS = (bookId: string) =>
  ["bookmarks", "status", bookId] as const;

export const QK_BOOKMARKS = (opts: { folderId?: string; page: number }) =>
  ["bookmarks", "list", opts] as const;

export async function getBookmarkFolders(): Promise<BookmarkFolder[]> {
  const res = await apiGet<unknown>("/users/me/bookmarks/folders");
  return normalizeFolders(res);
}

function normalizeFolder(raw: unknown): BookmarkFolder | null {
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as Record<string, unknown>;
  const id = pickString(obj.id ?? obj._id ?? obj.folder_id ?? obj.folderId);
  const name = pickString(obj.name ?? obj.title ?? obj.folder_name ?? obj.folderName);
  if (!id && !name) return null;
  return {
    id,
    name,
    bookmark_count: Number(obj.bookmark_count ?? obj.count ?? obj.bookmarks_count ?? 0) || 0,
    is_default: obj.is_default === true || obj.default === true,
    created_at: pickString(obj.created_at ?? obj.createdAt) || undefined,
    updated_at: pickString(obj.updated_at ?? obj.updatedAt) || undefined,
  };
}

function normalizeFolders(res: unknown): BookmarkFolder[] {
  let payload: unknown = res;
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
      (Array.isArray(obj.items) ? obj.items : null) ??
      (Array.isArray(obj.folders) ? obj.folders : null) ??
      (Array.isArray(obj.data) ? obj.data : null);
  }
  if (arr) {
    const folders = arr
      .map(normalizeFolder)
      .filter((f): f is BookmarkFolder => f !== null);
    if (folders.length > 0 || arr.length === 0) return folders;
  }
  console.warn("[bookmarks] unexpected folders response shape:", res);
  return [];
}

export async function createBookmarkFolder(
  payload: CreateBookmarkFolderPayload
): Promise<BookmarkFolder> {
  return apiPost<BookmarkFolder>("/users/me/bookmarks/folders", payload);
}

export async function renameBookmarkFolder(
  id: string,
  payload: RenameBookmarkFolderPayload
): Promise<BookmarkFolder> {
  return apiPatch<BookmarkFolder>(`/users/me/bookmarks/folders/${id}`, payload);
}

export async function deleteBookmarkFolder(id: string): Promise<void> {
  return apiDelete<void>(`/users/me/bookmarks/folders/${id}`);
}

export async function getBookmarks(opts?: {
  folderId?: string;
  page?: number;
  pageSize?: number;
}): Promise<PaginatedResponse<Bookmark>> {
  const res = await apiGet<unknown>("/users/me/bookmarks", {
    query: {
      folder_id: opts?.folderId,
      page: opts?.page,
      page_size: opts?.pageSize,
    },
  });
  return normalizeBookmarksPage(res);
}

function normalizeBookmark(raw: unknown): Bookmark | null {
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as Record<string, unknown>;

  const id = pickString(obj.id ?? obj.bookmark_id ?? obj._id);
  const bookId = pickString(obj.book_id ?? obj.bookId ?? obj.book?.id);
  const folderId = pickString(
    obj.folder_id ?? obj.folderId ?? obj.folder?.id
  );
  if (!id && !bookId) return null;

  let book: BookResponse | undefined;
  if (obj.book && typeof obj.book === "object") {
    book = normalizeBook(obj.book as Record<string, unknown>);
  } else {
    const built = normalizeBook(obj);
    if (built && (built.title || built.id || built.cover_url)) {
      book = built;
    }
  }

  return {
    id: id || bookId,
    book_id: bookId,
    folder_id: folderId,
    folder_name: pickString(obj.folder_name ?? obj.folderName),
    created_at: pickString(obj.created_at ?? obj.createdAt),
    book,
  };
}

function pickString(v: unknown): string {
  if (v === null || v === undefined) return "";
  if (typeof v === "string") return v;
  if (typeof v === "number" || typeof v === "boolean") return String(v);
  return "";
}

function pickStringOrNull(v: unknown): string | null {
  if (v === null || v === undefined) return null;
  if (typeof v === "string") return v || null;
  if (typeof v === "number" || typeof v === "boolean") return String(v);
  return null;
}

function normalizeBook(obj: Record<string, unknown>): BookResponse | undefined {
  const title = pickString(obj.title ?? obj.book_title);
  if (!title && !obj.cover_url && !obj.id) return undefined;

  const categoriesRaw = obj.categories;
  let categories: string[] | undefined;
  if (Array.isArray(categoriesRaw)) {
    categories = categoriesRaw
      .map((c) =>
        c && typeof c === "object"
          ? pickString((c as Record<string, unknown>).name)
          : pickString(c)
      )
      .filter(Boolean);
  }

  return {
    id: pickString(obj.book_id ?? obj.id),
    title,
    description: pickStringOrNull(obj.description),
    cover_url: pickStringOrNull(obj.cover_url ?? obj.cover_image_url ?? obj.cover),
    cover_gradient: pickStringOrNull(obj.cover_gradient),
    language: pickString(obj.language) || undefined,
    user_id: pickString(obj.user_id) || undefined,
    author_name: pickStringOrNull(obj.author_name ?? obj.author),
    author_username: pickStringOrNull(obj.author_username ?? obj.author_username),
    author_picture: pickStringOrNull(obj.author_picture ?? obj.author_avatar),
    categories,
    is_public: obj.is_public === true,
    is_completed: obj.is_completed === true,
    is_featured: obj.is_featured === true,
    adult_mode: obj.adult_mode === true,
    chapter_count: Number(obj.chapter_count) || undefined,
    word_count: Number(obj.word_count) || undefined,
    follower_count: Number(obj.follower_count) || undefined,
    like_count: Number(obj.like_count) || undefined,
    view_count: Number(obj.view_count) || undefined,
    rating_avg: Number(obj.rating_avg) || undefined,
    rating_count: Number(obj.rating_count) || undefined,
    comment_count: Number(obj.comment_count) || undefined,
    status: pickString(obj.status) || undefined,
    created_at: pickString(obj.created_at) || undefined,
    updated_at: pickString(obj.updated_at) || undefined,
  };
}

function normalizeBookmarksPage(res: unknown): PaginatedResponse<Bookmark> {
  let payload: unknown = res;
  if (payload && typeof payload === "object") {
    const obj = payload as Record<string, unknown>;
    if (obj.data && typeof obj.data === "object") {
      payload = obj.data;
    }
  }

  if (payload && typeof payload === "object") {
    const obj = payload as Record<string, unknown>;
    const rawItems = obj.items ?? obj.bookmarks ?? obj.list ?? obj.data;
    if (Array.isArray(rawItems)) {
      const items = rawItems
        .map(normalizeBookmark)
        .filter((b): b is Bookmark => b !== null);
      const total =
        Number(obj.total ?? obj.total_count ?? items.length) || items.length;
      const page = Number(obj.page ?? obj.current_page) || 1;
      const pageSize =
        Number(obj.page_size ?? obj.pageSize ?? obj.per_page ?? obj.limit) ||
        items.length;
      const totalPages =
        Number(obj.total_pages ?? obj.totalPages ?? obj.pages) ||
        (pageSize > 0 ? Math.ceil(total / pageSize) : 1);
      return { items, total, page, page_size: pageSize, total_pages: totalPages };
    }
    const single = normalizeBookmark(obj);
    if (single) {
      return { items: [single], total: 1, page: 1, page_size: 1, total_pages: 1 };
    }
  }

  if (Array.isArray(payload)) {
    const items = payload
      .map(normalizeBookmark)
      .filter((b): b is Bookmark => b !== null);
    return {
      items,
      total: items.length,
      page: 1,
      page_size: items.length,
      total_pages: 1,
    };
  }

  console.warn("[bookmarks] unexpected bookmarks response shape:", res);
  return { items: [], total: 0, page: 1, page_size: 0, total_pages: 0 };
}

function normalizeFolderRef(raw: unknown): BookmarkFolderRef | null {
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as Record<string, unknown>;

  const rawId =
    obj.folder_id ?? obj.id ?? obj.folderId ?? obj.folderID ?? obj.bookmark_folder_id;
  const folderId =
    rawId === null || rawId === undefined
      ? ""
      : typeof rawId === "string"
      ? rawId
      : String(rawId);

  const rawName =
    obj.folder_name ?? obj.name ?? obj.folderName ?? obj.title;
  const folderName =
    rawName === null || rawName === undefined
      ? ""
      : typeof rawName === "string"
      ? rawName
      : String(rawName);

  if (!folderId) return null;
  return { folder_id: folderId, folder_name: folderName };
}

function normalizeBookmarkStatus(data: unknown): BookmarkStatus {
  if (data && typeof data === "object") {
    const obj = data as Record<string, unknown>;

    if (Array.isArray(obj.folders)) {
      const folders = obj.folders
        .map(normalizeFolderRef)
        .filter((f): f is BookmarkFolderRef => f !== null);
      return {
        bookmarked: Boolean(obj.bookmarked) || folders.length > 0,
        folders,
      };
    }

    const rawFolderIds = obj.folder_ids ?? obj.folderIds ?? obj.folder_id_list;
    if (Array.isArray(rawFolderIds)) {
      const folders: BookmarkFolderRef[] = rawFolderIds
        .map((raw) => {
          if (raw === null || raw === undefined) return null;
          const id = typeof raw === "string" ? raw : String(raw);
          return id ? { folder_id: id, folder_name: "" } : null;
        })
        .filter((f): f is BookmarkFolderRef => f !== null);
      return {
        bookmarked: Boolean(obj.bookmarked) || folders.length > 0,
        folders,
      };
    }

    if ("folder_id" in obj || "id" in obj) {
      const ref = normalizeFolderRef(obj);
      return {
        bookmarked: Boolean(obj.bookmarked) || ref !== null,
        folders: ref ? [ref] : [],
      };
    }

    if ("bookmarked" in obj) {
      return { bookmarked: Boolean(obj.bookmarked), folders: [] };
    }
  }
  return { bookmarked: false, folders: [] };
}

export async function getBookmarkStatus(
  bookId: string
): Promise<BookmarkStatus> {
  const res = await apiGet<unknown>(`/books/${bookId}/bookmark`);
  return normalizeBookmarkStatus(res);
}

export async function addBookmark(
  bookId: string,
  folderId?: string
): Promise<BookmarkStatus> {
  const payload: AddBookmarkPayload = folderId ? { folder_id: folderId } : {};
  const res = await apiPost<unknown>(`/books/${bookId}/bookmark`, payload);
  return normalizeBookmarkStatus(res);
}

export async function removeBookmark(
  bookId: string,
  folderId?: string
): Promise<void> {
  return apiDelete<void>(`/books/${bookId}/bookmark`, {
    query: folderId ? { folder_id: folderId } : undefined,
  });
}
