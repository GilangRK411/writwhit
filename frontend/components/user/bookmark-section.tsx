"use client";

import { useState, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { motion, AnimatePresence } from "framer-motion";
import {
  Bookmark as BookmarkIcon,
  Inbox,
  Loader2,
  AlertCircle,
  FileText,
  Trash2,
  Globe,
  User as UserIcon,
  FolderOpen,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import {
  getBookmarks,
  getBookmarkFolders,
  removeBookmark,
  QK_BOOKMARKS,
  QK_BOOKMARK_FOLDERS,
  QK_BOOKMARK_STATUS,
} from "@/lib/api/bookmarks";
import type { Bookmark, BookmarkFolder } from "@/types/api";
import { ApiError } from "@/types/api";
import { buildBookPath } from "@/lib/router";
import { cn } from "@/lib/utils";

// ─── BookmarkSection ─────────────────────────────────────────────────────
interface BookmarkSectionProps {
  isOwnProfile: boolean;
  ownerDisplayName: string;
}

const PAGE_SIZE = 20;

export function BookmarkSection({
  isOwnProfile,
  ownerDisplayName,
}: BookmarkSectionProps) {
  const foldersQuery = useQuery({
    queryKey: QK_BOOKMARK_FOLDERS,
    queryFn: getBookmarkFolders,
    enabled: isOwnProfile,
    staleTime: 60_000,
    retry: 1,
    throwOnError: false,
  });

  const folders = foldersQuery.data ?? [];

  // ── Active folder selection ──
  const [activeFolderId, setActiveFolderId] = useState<string | undefined>(
    undefined
  );
  const [page, setPage] = useState(1);

  useEffect(() => {
    if (activeFolderId === undefined && folders.length > 0) {
      setActiveFolderId(folders[0].id);
      setPage(1);
    }
  }, [activeFolderId, folders]);

  const effectiveFolderId =
    activeFolderId ?? folders[0]?.id ?? undefined;

  // ── Fetch bookmarks for the active folder + page ──
  const bookmarksQuery = useQuery({
    queryKey: QK_BOOKMARKS({ folderId: effectiveFolderId, page }),
    queryFn: () =>
      getBookmarks({
        folderId: effectiveFolderId,
        page,
        pageSize: PAGE_SIZE,
      }),
    enabled:
      isOwnProfile && effectiveFolderId !== undefined,
    staleTime: 30_000,
    retry: 1,
    throwOnError: false,
  });

  // ── Handlers ──
  function handleSelectFolder(folderId: string) {
    if (folderId === effectiveFolderId) return;
    setActiveFolderId(folderId);
    setPage(1);
  }

  function handlePrevPage() {
    setPage((p) => Math.max(1, p - 1));
  }

  function handleNextPage(totalPages: number) {
    setPage((p) => Math.min(totalPages, p + 1));
  }

  // ── Not own profile: bookmarks are private ──
  if (!isOwnProfile) {
    return <PrivacyNotice ownerDisplayName={ownerDisplayName} />;
  }

  // ── Folders loading ──
  if (foldersQuery.isLoading) {
    return (
      <SectionShell header={<SectionHeaderSkeleton />}>
        <FolderFilterSkeleton />
        <BookmarkListSkeleton />
      </SectionShell>
    );
  }

  // ── Folders error ──
  if (foldersQuery.isError) {
    return (
      <SectionShell>
        <FolderListErrorState onRetry={() => foldersQuery.refetch()} />
      </SectionShell>
    );
  }

  // ── No folders yet ──
  if (folders.length === 0) {
    return (
      <SectionShell header={<SectionHeader totalBookmarks={0} />}>
        <div className="flex flex-col items-center justify-center gap-3 py-16 text-center rounded-xl border border-dashed border-zinc-200 dark:border-zinc-800">
          <div className="rounded-full bg-zinc-100 dark:bg-zinc-900 p-4">
            <FolderOpen className="h-8 w-8 text-zinc-400" />
          </div>
          <p className="text-sm font-medium text-zinc-700 dark:text-zinc-200">
            Belum ada folder bookmark
          </p>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 max-w-sm">
            Buka halaman sebuah buku, klik tombol Bookmark, lalu pilih folder
            atau buat folder baru. Bookmark akan tersimpan otomatis ke folder
            yang dipilih.
          </p>
        </div>
      </SectionShell>
    );
  }

  // ── Main view ──
  const totalBookmarks = folders.reduce(
    (sum, f) => sum + (f.bookmark_count ?? 0),
    0
  );
  const items = bookmarksQuery.data?.items ?? [];
  const totalPages = bookmarksQuery.data?.total_pages ?? 1;
  const activeFolder = folders.find((f) => f.id === effectiveFolderId);

  return (
    <SectionShell header={<SectionHeader totalBookmarks={totalBookmarks} />}>
      {/* Folder filter pills */}
      <FolderFilter
        folders={folders}
        activeFolderId={effectiveFolderId}
        onSelect={handleSelectFolder}
      />

      {/* Active folder */}
      <BookmarksPane
        key={effectiveFolderId}
        query={bookmarksQuery}
        items={items}
        activeFolderName={activeFolder?.name}
        totalPages={totalPages}
        page={page}
        onPrev={handlePrevPage}
        onNext={() => handleNextPage(totalPages)}
      />
    </SectionShell>
  );
}

// ─── Section shell + header ──────────────────────────────────────────────
function SectionShell({
  header,
  children,
}: {
  header?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-4">
      {header}
      {children}
    </div>
  );
}

function SectionHeader({ totalBookmarks }: { totalBookmarks: number }) {
  return (
    <div className="flex items-center gap-2">
      <BookmarkIcon className="h-5 w-5 text-orange-500" />
      <h2 className="text-lg sm:text-xl font-bold text-zinc-950 dark:text-zinc-50">
        Bookmark
      </h2>
      <span className="text-sm text-zinc-400 dark:text-zinc-500">
        ({totalBookmarks})
      </span>
    </div>
  );
}

function SectionHeaderSkeleton() {
  return (
    <div className="flex items-center gap-2">
      <Skeleton className="h-5 w-5 rounded" />
      <Skeleton className="h-6 w-24" />
      <Skeleton className="h-4 w-10" />
    </div>
  );
}

// ─── Folder filter (pills) ───────────────────────────────────────────────
function FolderFilter({
  folders,
  activeFolderId,
  onSelect,
}: {
  folders: BookmarkFolder[];
  activeFolderId: string | undefined;
  onSelect: (folderId: string) => void;
}) {
  return (
    <div className="flex items-center gap-2 overflow-x-auto pb-1 -mx-1 px-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
      {folders.map((f) => (
        <FolderPill
          key={f.id}
          folder={f}
          active={f.id === activeFolderId}
          onClick={() => onSelect(f.id)}
        />
      ))}
    </div>
  );
}

function FolderPill({
  folder,
  active,
  onClick,
}: {
  folder: BookmarkFolder;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium whitespace-nowrap border transition-colors",
        active
          ? "bg-orange-500 text-white border-orange-500 hover:bg-orange-600"
          : "bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 border-zinc-200 dark:border-zinc-800 hover:border-orange-300 dark:hover:border-orange-700 hover:text-orange-600 dark:hover:text-orange-400"
      )}
    >
      <span>{folder.name}</span>
      {folder.is_default && (
        <span
          className={cn(
            "text-[10px] uppercase tracking-wide",
            active ? "text-orange-100" : "text-zinc-400 dark:text-zinc-500"
          )}
        >
          Default
        </span>
      )}
      {folder.bookmark_count > 0 && (
        <span
          className={cn(
            "text-[10px] rounded-full px-1.5 py-0.5",
            active
              ? "bg-white/20 text-white"
              : "bg-zinc-100 dark:bg-zinc-800 text-zinc-500 dark:text-zinc-400"
          )}
        >
          {folder.bookmark_count}
        </span>
      )}
    </button>
  );
}

function FolderFilterSkeleton() {
  return (
    <div className="flex items-center gap-2 overflow-x-auto pb-1 -mx-1 px-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
      {Array.from({ length: 3 }).map((_, i) => (
        <Skeleton key={i} className="h-8 w-24 rounded-full shrink-0" />
      ))}
    </div>
  );
}

// ─── Bookmarks pane (list + pagination) ─────────────────────────────────
function BookmarksPane({
  query,
  items,
  activeFolderName,
  totalPages,
  page,
  onPrev,
  onNext,
}: {
  query: ReturnType<typeof useQuery>;
  items: Bookmark[];
  activeFolderName: string | undefined;
  totalPages: number;
  page: number;
  onPrev: () => void;
  onNext: () => void;
}) {
  const isLoading = query.isLoading;
  const isError = query.isError;

  return (
    <div className="flex flex-col gap-3">
      {/* Folder breadcrumb */}
      {activeFolderName && (
        <div className="flex items-center gap-1.5 text-xs text-zinc-500 dark:text-zinc-400 px-1">
          <FolderOpen className="h-3.5 w-3.5 text-orange-500" />
          <span className="font-medium text-zinc-700 dark:text-zinc-300">
            {activeFolderName}
          </span>
        </div>
      )}

      {/* Bookmark list */}
      {isError ? (
        <BookmarksErrorState onRetry={() => query.refetch()} />
      ) : isLoading ? (
        <BookmarkListSkeleton />
      ) : items.length === 0 ? (
        <EmptyFolderState folderName={activeFolderName ?? ""} />
      ) : (
        <AnimatePresence mode="popLayout" initial={false}>
          {items.map((bm, i) => (
            <BookmarkCard
              key={bm.id || bm.book_id}
              bookmark={bm}
              index={i}
            />
          ))}
        </AnimatePresence>
      )}

      {/* Pagination */}
      {!isError && !isLoading && items.length > 0 && totalPages > 1 && (
        <div className="flex items-center justify-center gap-2 pt-2">
          <Button
            variant="outline"
            size="sm"
            onClick={onPrev}
            disabled={page <= 1}
            className="gap-1"
          >
            <ChevronLeft className="h-4 w-4" />
            <span className="hidden sm:inline">Sebelumnya</span>
          </Button>
          <span className="text-sm text-zinc-500 dark:text-zinc-400 px-2">
            Halaman {page} dari {totalPages}
          </span>
          <Button
            variant="outline"
            size="sm"
            onClick={onNext}
            disabled={page >= totalPages}
            className="gap-1"
          >
            <span className="hidden sm:inline">Berikutnya</span>
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>
      )}
    </div>
  );
}

// ─── Bookmark card ───────────────────────────────────────────────────────
function BookmarkCard({
  bookmark,
  index,
}: {
  bookmark: Bookmark;
  index: number;
}) {
  const queryClient = useQueryClient();
  const [removing, setRemoving] = useState(false);

  const book = bookmark.book;
  const cover = book?.cover_url;
  const title = book?.title || "Tanpa Judul";
  const description = book?.description;
  const language = book?.language;
  const authorName = book?.author_name || book?.author_username;
  const bookId = bookmark.book_id || book?.id;

  const removeMutation = useMutation({
    mutationFn: () => removeBookmark(bookId, bookmark.folder_id || undefined),
    onMutate: () => {
      setRemoving(true);
      queryClient.setQueriesData(
        { queryKey: ["bookmarks", "list"] },
        (old: unknown) => {
          if (!old || typeof old !== "object") return old;
          const pageData = old as {
            items?: Bookmark[];
            total?: number;
            page?: number;
            page_size?: number;
            total_pages?: number;
          };
          if (!Array.isArray(pageData.items)) return old;
          const nextItems = pageData.items.filter(
            (b) => b && b.id !== bookmark.id
          );
          return {
            ...pageData,
            items: nextItems,
            total: Math.max(0, (pageData.total ?? nextItems.length) - 1),
          };
        }
      );
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: QK_BOOKMARK_FOLDERS });
      queryClient.invalidateQueries({ queryKey: ["bookmarks", "list"] });
      if (bookId) {
        queryClient.invalidateQueries({
          queryKey: QK_BOOKMARK_STATUS(bookId),
        });
      }
      toast.success("Bookmark dihapus");
    },
    onError: (err) => {
      queryClient.invalidateQueries({ queryKey: ["bookmarks", "list"] });
      queryClient.invalidateQueries({ queryKey: QK_BOOKMARK_FOLDERS });
      const msg =
        err instanceof ApiError
          ? err.code === 0
            ? "Server tidak dapat dijangkau."
            : err.message
          : "Gagal menghapus bookmark.";
      toast.error(msg);
    },
    onSettled: () => setRemoving(false),
  });

  return (
    <motion.a
      href={buildBookPath(bookId)}
      layout
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -8 }}
      transition={{ duration: 0.25, delay: Math.min(index * 0.04, 0.25) }}
      className="flex items-start gap-4 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4 shadow-sm hover:shadow-md hover:border-zinc-300 dark:hover:border-zinc-700 transition-all group"
    >
      {/* Cover thumbnail */}
      <div className="w-16 h-24 sm:w-20 sm:h-28 rounded-md overflow-hidden border border-zinc-200 dark:border-zinc-800 shrink-0 bg-zinc-100 dark:bg-zinc-800">
        {cover ? (
          <img
            src={cover}
            alt={title}
            className="w-full h-full object-cover group-hover:scale-105 transition-transform"
          />
        ) : (
          <div className="w-full h-full flex items-center justify-center text-zinc-300 dark:text-zinc-600">
            <FileText className="h-6 w-6" />
          </div>
        )}
      </div>

      {/* Details */}
      <div className="flex-1 min-w-0 flex flex-col gap-1.5">
        <div className="flex items-start justify-between gap-3">
          <h3 className="font-semibold text-zinc-950 dark:text-zinc-50 line-clamp-1 group-hover:text-orange-600 dark:group-hover:text-orange-400 transition-colors flex-1 min-w-0">
            {title}
          </h3>

          {/* Remove button */}
          <button
            type="button"
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              if (removing) return;
              removeMutation.mutate();
            }}
            disabled={removing}
            aria-label="Hapus dari bookmark"
            title="Hapus dari bookmark"
            className="shrink-0 rounded-md p-1.5 text-zinc-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 dark:hover:text-rose-400 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
          >
            {removing ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Trash2 className="h-4 w-4" />
            )}
          </button>
        </div>

        {/* Author + language */}
        <div className="flex items-center gap-3 text-xs text-zinc-500 dark:text-zinc-400 flex-wrap">
          {authorName && (
            <span className="flex items-center gap-1">
              <UserIcon className="h-3 w-3" />
              <span className="truncate max-w-[140px] sm:max-w-[200px]">
                {authorName}
              </span>
            </span>
          )}
          {language && (
            <Badge
              variant="secondary"
              className="bg-zinc-100 dark:bg-zinc-800 text-zinc-500 dark:text-zinc-400 font-normal text-[10px] py-0 h-5 gap-1"
            >
              <Globe className="h-2.5 w-2.5" />
              {language}
            </Badge>
          )}
        </div>

        {/* Description */}
        {description && (
          <p className="text-sm text-zinc-500 dark:text-zinc-400 line-clamp-2 leading-relaxed">
            {description}
          </p>
        )}

        {/* Saved date */}
        {bookmark.created_at && (
          <p className="text-[11px] text-zinc-400 dark:text-zinc-500 mt-0.5">
            Disimpan {formatRelativeTime(bookmark.created_at)}
          </p>
        )}
      </div>
    </motion.a>
  );
}

// ─── Empty / error / loading states ──────────────────────────────────────
function EmptyFolderState({ folderName }: { folderName: string }) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 py-16 text-center rounded-xl border border-dashed border-zinc-200 dark:border-zinc-800">
      <div className="rounded-full bg-zinc-100 dark:bg-zinc-900 p-4">
        <Inbox className="h-8 w-8 text-zinc-400" />
      </div>
      <p className="text-sm font-medium text-zinc-700 dark:text-zinc-200">
        Folder &ldquo;{folderName}&rdquo; kosong
      </p>
      <p className="text-xs text-zinc-500 dark:text-zinc-400 max-w-sm">
        Bookmark yang kamu simpan ke folder ini akan muncul di sini.
      </p>
    </div>
  );
}

function BookmarksErrorState({ onRetry }: { onRetry: () => void }) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 py-16 text-center rounded-xl border border-dashed border-rose-200 dark:border-rose-900/50">
      <div className="rounded-full bg-rose-100 dark:bg-rose-950/50 p-4">
        <AlertCircle className="h-8 w-8 text-rose-500" />
      </div>
      <p className="text-sm font-medium text-zinc-700 dark:text-zinc-200">
        Gagal memuat bookmark
      </p>
      <Button variant="outline" size="sm" onClick={onRetry}>
        <Loader2 className="h-4 w-4" />
        Coba lagi
      </Button>
    </div>
  );
}

function FolderListErrorState({ onRetry }: { onRetry: () => void }) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 py-16 text-center rounded-xl border border-dashed border-rose-200 dark:border-rose-900/50">
      <div className="rounded-full bg-rose-100 dark:bg-rose-950/50 p-4">
        <AlertCircle className="h-8 w-8 text-rose-500" />
      </div>
      <p className="text-sm font-medium text-zinc-700 dark:text-zinc-200">
        Gagal memuat daftar folder
      </p>
      <Button variant="outline" size="sm" onClick={onRetry}>
        <Loader2 className="h-4 w-4" />
        Coba lagi
      </Button>
    </div>
  );
}

function PrivacyNotice({ ownerDisplayName }: { ownerDisplayName: string }) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 py-16 text-center rounded-xl border border-dashed border-zinc-200 dark:border-zinc-800">
      <div className="rounded-full bg-zinc-100 dark:bg-zinc-900 p-4">
        <BookmarkIcon className="h-8 w-8 text-zinc-400" />
      </div>
      <p className="text-sm font-medium text-zinc-700 dark:text-zinc-200">
        Bookmark bersifat privat
      </p>
      <p className="text-xs text-zinc-500 dark:text-zinc-400 max-w-sm">
        {ownerDisplayName} memilih untuk menyimpan daftar bookmark-nya secara
        privat. Hanya pemilik yang dapat melihatnya.
      </p>
    </div>
  );
}

function BookmarkListSkeleton() {
  return (
    <div className="flex flex-col gap-3">
      {Array.from({ length: 4 }).map((_, i) => (
        <div
          key={i}
          className="flex items-start gap-4 rounded-xl border border-zinc-200 dark:border-zinc-800 p-4"
        >
          <Skeleton className="w-16 h-24 sm:w-20 sm:h-28 rounded-md shrink-0" />
          <div className="flex-1 flex flex-col gap-2">
            <Skeleton className="h-5 w-3/4" />
            <Skeleton className="h-3 w-32" />
            <Skeleton className="h-3 w-full" />
            <Skeleton className="h-3 w-2/3" />
          </div>
        </div>
      ))}
    </div>
  );
}

// ─── Helpers ─────────────────────────────────────────────────────────────
function formatRelativeTime(input: string | number | Date): string {
  const d = new Date(input);
  if (isNaN(d.getTime())) return "";
  const now = Date.now();
  const diffMs = now - d.getTime();
  const sec = Math.floor(diffMs / 1000);
  if (sec < 60) return "baru saja";
  const min = Math.floor(sec / 60);
  if (min < 60) return `${min} menit lalu`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr} jam lalu`;
  const day = Math.floor(hr / 24);
  if (day < 30) return `${day} hari lalu`;
  const month = Math.floor(day / 30);
  if (month < 12) return `${month} bulan lalu`;
  const year = Math.floor(month / 12);
  return `${year} tahun lalu`;
}
