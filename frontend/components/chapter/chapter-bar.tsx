"use client";

import {
  ArrowUp,
  Bookmark,
  Pencil,
  Trash2,
  Loader2,
  ChevronDown,
  Check,
  X,
  Eye,
  EyeOff,
  Droplet,
  BookOpen,
  Moon,
  Sun,
  FileText,
  ArrowLeft,
  Settings,
  RefreshCcwDot,
  History,
  Clock,
} from "lucide-react";
import { useTheme } from "next-themes";
import { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
} from "@/components/ui/dropdown-menu";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import type { ChapterStatus } from "@/types/api";
import { ROUTES } from "@/lib/router";

interface ChapterAuthorBarProps {
  isAuthor: boolean;
  status?: ChapterStatus | string;
  isEditing?: boolean;
  isDirty?: boolean;
  mutating?: boolean;
  upvoted?: boolean;
  upvoteCount?: number;
  onUpvote?: () => void;
  upvoting?: boolean;
  isAuthenticated?: boolean;
  hasCover?: boolean;
  coverOpacity?: number;
  showCover?: boolean;
  onCoverOpacityChange?: (opacity: number) => void;
  onToggleCover?: () => void;
  onToggleEdit?: () => void;
  onSaveChapter?: () => void;
  onCancelEdit?: () => void;
  onStatusChange?: (status: ChapterStatus | string) => void;
  onDelete?: () => void;
  isEditingContent?: boolean;
  onToggleEditContent?: () => void;
  onSaveContent?: () => void;
  onCancelContent?: () => void;
  savingContent?: boolean;
  contentDirty?: boolean;
  readMode?: boolean;
  onToggleReadMode?: () => void;
  chapterOrder?: number;
  wordCount?: number;
  chapterId?: string;
  onExitContent?: () => void;
  onRevertAllChanges?: () => void | Promise<void>;
  revertingAll?: boolean;
  onOpenCheckpoints?: () => void;
  lastSavedAt?: string;
}

export function ChapterAuthorBar({
  isAuthor,
  status,
  isEditing = false,
  isDirty = false,
  mutating = false,
  upvoted = false,
  upvoteCount,
  onUpvote,
  upvoting = false,
  isAuthenticated = false,
  hasCover = false,
  coverOpacity = 15,
  showCover = true,
  onCoverOpacityChange,
  onToggleCover,
  onToggleEdit,
  onSaveChapter,
  onCancelEdit,
  onStatusChange,
  onDelete,
  isEditingContent = false,
  onToggleEditContent,
  onSaveContent,
  onCancelContent,
  savingContent = false,
  contentDirty = false,
  readMode = false,
  onToggleReadMode,
  chapterOrder,
  wordCount,
  chapterId,
  onExitContent,
  onRevertAllChanges,
  revertingAll = false,
  onOpenCheckpoints,
  lastSavedAt,
}: ChapterAuthorBarProps) {
  const { resolvedTheme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const isDark = mounted && resolvedTheme === "dark";
  const [revertAllDialogOpen, setRevertAllDialogOpen] = useState(false);

  function formatLastSaved(iso?: string): string {
    if (!iso) return "";
    try {
      const date = new Date(iso);
      const diffMs = Date.now() - date.getTime();
      const diffMins = Math.floor(diffMs / 60000);
      if (diffMins < 1) return "just now";
      if (diffMins < 60) return `${diffMins}m ago`;
      const diffHours = Math.floor(diffMins / 60);
      if (diffHours < 24) return `${diffHours}h ago`;
      const diffDays = Math.floor(diffHours / 24);
      return `${diffDays}d ago`;
    } catch {
      return "";
    }
  }

  const statusLabel =
    status === "draft"
      ? "Draft"
      : status === "archived"
      ? "Archived"
      : "Published"; // default + "published"

  return (
    <div className={`sticky z-40 bg-zinc-950 text-white border-b border-zinc-800 ${readMode || isEditingContent ? "top-0" : "top-16"}`}>
      <div className={`max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-3 ${isEditingContent ? "h-16" : "h-12"}`}>
        {/* ── Edit Content mode navbar ── */}
        {isAuthor && isEditingContent ? (
          <>
            {/* Left side — back icon + chapter info (vertical) */}
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={onExitContent}
                className="flex items-center justify-center h-9 w-9 rounded-md text-zinc-300 hover:text-white hover:bg-zinc-800 transition-colors shrink-0"
                title="Back to chapter"
                aria-label="Back to chapter"
              >
                <ArrowLeft className="h-5 w-5" />
              </button>
              <div className="flex flex-col leading-tight min-w-0">
                <span className="text-sm font-semibold text-white truncate">
                  Chapter {chapterOrder ?? "—"}
                </span>
                <span className="text-xs text-zinc-400 tabular-nums truncate">
                  {typeof wordCount === "number" && wordCount >= 0
                    ? `${wordCount.toLocaleString()} words`
                    : "—"}
                </span>
              </div>
            </div>

            {/* Right side — Cancel + Save + Theme + Settings */}
            <div className="flex items-center gap-1.5 shrink-0">
              <Button
                size="sm"
                variant="ghost"
                className="text-zinc-300 hover:text-rose-400 hover:bg-rose-500/10 gap-1.5 h-9"
                onClick={onCancelContent}
                disabled={savingContent}
                title="Cancel content edit"
              >
                <X className="h-4 w-4" />
                <span className="text-xs hidden sm:inline">Cancel</span>
              </Button>
              <Button
                size="sm"
                variant="ghost"
                className="text-emerald-400 hover:text-emerald-300 hover:bg-emerald-500/10 gap-1.5 h-9"
                onClick={onSaveContent}
                disabled={!contentDirty || savingContent}
                title="Publish all content"
              >
                {savingContent ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Check className="h-4 w-4" />
                )}
                <span className="text-xs hidden sm:inline">Publish</span>
              </Button>
              {/* Theme toggle — Light/Dark. */}
              <Button
                size="sm"
                variant="ghost"
                className="text-zinc-300 hover:text-white hover:bg-zinc-800 h-9 w-9 p-0"
                onClick={() => setTheme(isDark ? "light" : "dark")}
                title={isDark ? "Switch to light mode" : "Switch to dark mode"}
                aria-label="Toggle theme"
              >
                {mounted ? (
                  isDark ? (
                    <Sun className="h-4 w-4" />
                  ) : (
                    <Moon className="h-4 w-4" />
                  )
                ) : (
                  <Moon className="h-4 w-4 opacity-0" />
                )}
              </Button>

              {/* Settings dropdown */}
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    size="sm"
                    variant="ghost"
                    className="text-zinc-300 hover:text-white hover:bg-zinc-800 h-9 w-9 p-0"
                    title="Settings"
                    aria-label="Settings"
                  >
                    <Settings className="h-4 w-4" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-56">
                  <DropdownMenuLabel className="text-xs text-zinc-500 uppercase tracking-wider">
                    Settings
                  </DropdownMenuLabel>
                  <DropdownMenuSeparator />
                  {lastSavedAt && (
                    <div className="px-3 py-1.5 text-xs text-zinc-400 dark:text-zinc-500 flex items-center gap-1.5">
                      <Clock className="h-3 w-3" />
                      Last saved {formatLastSaved(lastSavedAt)}
                    </div>
                  )}
                  <DropdownMenuItem
                    onSelect={() => onOpenCheckpoints?.()}
                    disabled={revertingAll || savingContent}
                    className="gap-2 text-zinc-700 dark:text-zinc-300 focus:bg-zinc-100 dark:focus:bg-zinc-800 cursor-pointer"
                  >
                    <History className="h-4 w-4" />
                    <span>Checkpoints</span>
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    onSelect={() => setRevertAllDialogOpen(true)}
                    disabled={revertingAll || savingContent}
                    className="gap-2 text-amber-600 dark:text-amber-400 focus:bg-amber-50 dark:focus:bg-amber-500/10 cursor-pointer"
                  >
                    <RefreshCcwDot className="h-4 w-4" />
                    <span>Revert All Changes</span>
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>

              {/* Revert All Changes confirmation */}
              <AlertDialog
                open={revertAllDialogOpen}
                onOpenChange={setRevertAllDialogOpen}
              >
                <AlertDialogContent>
                  <AlertDialogHeader>
                    <AlertDialogTitle>Revert all changes?</AlertDialogTitle>
                    <AlertDialogDescription>
                      This will discard <strong>all</strong> unsaved changes to every
                      paragraph and reload the latest content from the server. This
                      action cannot be undone.
                    </AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel disabled={revertingAll}>
                      Cancel
                    </AlertDialogCancel>
                    <AlertDialogAction
                      onClick={async (e) => {
                        e.preventDefault();
                        try {
                          await onRevertAllChanges?.();
                        } finally {
                          setRevertAllDialogOpen(false);
                        }
                      }}
                      disabled={revertingAll}
                      className="bg-amber-600 hover:bg-amber-700 text-white"
                    >
                      {revertingAll ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <RefreshCcwDot className="h-3.5 w-3.5" />
                      )}
                      Revert All
                    </AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
            </div>
          </>
        ) : (
        <>
        {/* Left side — reader actions (hidden in content edit mode) */}
        {!isEditingContent && (
        <div className="flex items-center gap-1">
          {/* Upvote. */}
          {isAuthenticated ? (
            <Button
              size="sm"
              variant="ghost"
              className={`gap-1.5 transition-colors ${
                upvoted
                  ? "text-amber-400 hover:text-amber-300 hover:bg-amber-500/10"
                  : "text-zinc-300 hover:text-white hover:bg-zinc-800"
              }`}
              onClick={onUpvote}
              disabled={upvoting}
              title={upvoted ? "Remove upvote" : "Upvote chapter"}
            >
              <ArrowUp className="h-4 w-4" />
              <span className="text-xs">Upvote</span>
              {typeof upvoteCount === "number" && upvoteCount > 0 && (
                <span className="text-xs tabular-nums opacity-80">
                  {upvoteCount}
                </span>
              )}
            </Button>
          ) : (
            <Button
              asChild
              size="sm"
              variant="ghost"
              className="text-zinc-300 hover:text-white hover:bg-zinc-800 gap-1.5"
              title="Sign in to upvote"
            >
              <a href={ROUTES.LOGIN}>
                <ArrowUp className="h-4 w-4" />
                <span className="text-xs">Upvote</span>
              </a>
            </Button>
          )}
          <Button
            size="sm"
            variant="ghost"
            className="text-zinc-300 hover:text-white hover:bg-zinc-800"
            title="Bookmark book (coming soon)"
            aria-label="Bookmark"
          >
            <Bookmark className="h-4 w-4" />
          </Button>

          {/* Cover Opacity dropdown */}
          {hasCover && (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  size="sm"
                  variant="ghost"
                  className="text-zinc-300 hover:text-white hover:bg-zinc-800 gap-1.5"
                  title="Cover opacity"
                  aria-label="Cover opacity"
                >
                  <Droplet className="h-4 w-4" />
                  <span className="text-xs tabular-nums">{coverOpacity}%</span>
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="start" className="w-56">
                <DropdownMenuLabel className="text-xs text-zinc-500 uppercase tracking-wider">
                  Cover Opacity
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                {/* Show/Hide toggle */}
                <button
                  type="button"
                  onClick={onToggleCover}
                  className="flex items-center gap-2 w-full px-2 py-1.5 text-sm text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 rounded-sm transition-colors"
                >
                  {showCover ? (
                    <Eye className="h-4 w-4 text-zinc-400" />
                  ) : (
                    <EyeOff className="h-4 w-4 text-zinc-400" />
                  )}
                  {showCover ? "Hide cover" : "Show cover"}
                </button>
                <DropdownMenuSeparator />
                {/* Opacity slider — only visible when cover is shown */}
                {showCover && (
                  <div className="px-2 py-2 flex flex-col gap-2">
                    <div className="flex items-center gap-2">
                      <input
                        type="range"
                        min={0}
                        max={100}
                        value={coverOpacity}
                        onChange={(e) =>
                          onCoverOpacityChange?.(Number(e.target.value))
                        }
                        className="w-full h-1.5 accent-orange-500"
                        aria-label="Cover opacity"
                      />
                      <span className="text-xs text-zinc-500 dark:text-zinc-400 w-10 text-right tabular-nums">
                        {coverOpacity}%
                      </span>
                    </div>
                    {/* Quick presets */}
                    <div className="flex items-center gap-1">
                      {[0, 15, 50, 100].map((preset) => (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => onCoverOpacityChange?.(preset)}
                          className={`flex-1 h-6 text-[10px] rounded transition-colors ${
                            coverOpacity === preset
                              ? "bg-orange-100 text-orange-700 dark:bg-orange-500/20 dark:text-orange-400 font-medium"
                              : "text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                          }`}
                        >
                          {preset}%
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        </div>
        )}

        {/* Normal author actions (hidden when isEditingContent */}
        {isAuthor ? (
          /* ── Normal author actions ── */
          <div className="flex items-center gap-1.5">
            {isEditing ? (
              <>
                <Button
                  size="sm"
                  variant="ghost"
                  className="text-emerald-400 hover:text-emerald-300 hover:bg-emerald-500/10 gap-1.5"
                  onClick={onSaveChapter}
                  disabled={!isDirty || mutating || isEditingContent}
                  title={isEditingContent ? "Exit content edit first" : "Save changes"}
                >
                  {mutating ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Check className="h-4 w-4" />
                  )}
                  <span className="text-xs hidden sm:inline">Save</span>
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  className="text-zinc-300 hover:text-rose-400 hover:bg-rose-500/10 gap-1.5"
                  onClick={onCancelEdit}
                  disabled={mutating || isEditingContent}
                  title={isEditingContent ? "Exit content edit first" : "Cancel edit"}
                >
                  <X className="h-4 w-4" />
                  <span className="text-xs hidden sm:inline">Cancel</span>
                </Button>
              </>
            ) : (
              <Button
                size="sm"
                variant="ghost"
                className="text-zinc-300 hover:text-white hover:bg-zinc-800 gap-1.5"
                onClick={onToggleEdit}
                disabled={mutating}
                title="Edit chapter (title, summary)"
              >
                <Pencil className="h-4 w-4" />
                <span className="text-xs hidden sm:inline">Edit Chapter</span>
              </Button>
            )}

            {/* When editing: show "Edit Content" toggle (replaces Status dropdown).
                When NOT editing: show Status dropdown. */}
            {isEditing ? (
              /* Edit Content toggle. */
              <Button
                size="sm"
                variant="ghost"
                className={`gap-1.5 transition-colors ${
                  isEditingContent
                    ? "text-amber-400 hover:text-amber-300 hover:bg-amber-500/10"
                    : "text-zinc-300 hover:text-white hover:bg-zinc-800"
                }`}
                onClick={onToggleEditContent}
                disabled={mutating}
                title={isEditingContent ? "Exit Content Edit" : "Edit Content"}
                aria-pressed={isEditingContent}
              >
                <FileText className="h-4 w-4" />
                <span className="text-xs hidden sm:inline">
                  {isEditingContent ? "Exit Content" : "Edit Content"}
                </span>
              </Button>
            ) : (
              /* Status dropdown — only visible when NOT editing */
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    size="sm"
                    variant="ghost"
                    className="text-zinc-300 hover:text-white hover:bg-zinc-800 gap-1.5"
                    disabled={mutating}
                    title="Chapter status"
                  >
                    <span className="text-xs">{statusLabel}</span>
                    <ChevronDown className="h-3 w-3" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-40">
                  <DropdownMenuLabel className="text-xs text-zinc-500 uppercase tracking-wider">
                    Status
                  </DropdownMenuLabel>
                  <DropdownMenuSeparator />
                  <DropdownMenuRadioGroup
                    value={String(status ?? "published")}
                    onValueChange={(v) => onStatusChange?.(v)}
                  >
                    <DropdownMenuRadioItem value="published">
                      Published
                    </DropdownMenuRadioItem>
                    <DropdownMenuRadioItem value="draft">
                      Draft
                    </DropdownMenuRadioItem>
                    <DropdownMenuRadioItem value="archived">
                      Archived
                    </DropdownMenuRadioItem>
                  </DropdownMenuRadioGroup>
                </DropdownMenuContent>
              </DropdownMenu>
            )}

            {/* Delete → opens confirmation (parent-managed) */}
            <Button
              size="sm"
              variant="ghost"
              className="text-zinc-300 hover:text-rose-400 hover:bg-rose-500/10"
              onClick={onDelete}
              disabled={mutating || isEditing}
              title="Delete chapter"
              aria-label="Delete chapter"
            >
              {mutating ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Trash2 className="h-4 w-4" />
              )}
            </Button>
          </div>
        ) : null}
        </>
        )}

        {/* Right side. */}
        {!isAuthor && !isEditingContent && (
          <div className="flex items-center gap-1">
            {/* Theme toggle — shown ONLY when Read Mode is active */}
            {readMode && (
              <Button
                size="sm"
                variant="ghost"
                className="text-zinc-300 hover:text-white hover:bg-zinc-800"
                onClick={() => setTheme(isDark ? "light" : "dark")}
                title={isDark ? "Switch to light mode" : "Switch to dark mode"}
                aria-label="Toggle theme"
              >
                {isDark ? (
                  <Sun className="h-4 w-4" />
                ) : (
                  <Moon className="h-4 w-4" />
                )}
              </Button>
            )}

            {/* Read Mode toggle — always visible (non-author) */}
            <Button
              size="sm"
              variant="ghost"
              className={`gap-1.5 transition-colors ${
                readMode
                  ? "text-amber-400 hover:text-amber-300 hover:bg-amber-500/10"
                  : "text-zinc-300 hover:text-white hover:bg-zinc-800"
              }`}
              onClick={onToggleReadMode}
              title={readMode ? "Exit Read Mode" : "Enter Read Mode"}
              aria-label="Toggle Read Mode"
              aria-pressed={readMode}
            >
              <BookOpen className="h-4 w-4" />
              <span className="text-xs hidden sm:inline">
                {readMode ? "Exit Read" : "Read Mode"}
              </span>
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}