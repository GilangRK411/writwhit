"use client";

import { apiGet, apiPost, apiPatch, apiDelete } from "@/lib/api/client";
import type {
  Bookmark,
  BookmarkFolder,
  BookmarkFolderRef,
  BookmarkStatus,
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

function normalizeFolders(res: unknown): BookmarkFolder[] {
  if (Array.isArray(res)) return res as BookmarkFolder[];
  if (res && typeof res === "object") {
    const obj = res as Record<string, unknown>;
    if (Array.isArray(obj.items)) return obj.items as BookmarkFolder[];
    if (Array.isArray(obj.folders)) return obj.folders as BookmarkFolder[];
    if (Array.isArray(obj.data)) return obj.data as BookmarkFolder[];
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
  return apiGet<PaginatedResponse<Bookmark>>("/users/me/bookmarks", {
    query: {
      folder_id: opts?.folderId,
      page: opts?.page,
      page_size: opts?.pageSize,
    },
  });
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
