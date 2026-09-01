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
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
} from "@/components/ui/dropdown-menu";
import type { ChapterStatus } from "@/types/api";

interface ChapterAuthorBarProps {
  /** Author-only actions are shown when true. */
  isAuthor: boolean;
  /** Current chapter status. */
  status?: ChapterStatus | string;
  /** Whether inline chapter editing is active. */
  isEditing?: boolean;
  /** Whether the inline edit form has unsaved changes. */
  isDirty?: boolean;
  /** Whether an async mutation is in-flight. */
  mutating?: boolean;
  /** Whether the chapter has a cover image. */
  hasCover?: boolean;
  /** Cover backdrop opacity (0–100). */
  coverOpacity?: number;
  /** Whether the cover backdrop is visible. */
  showCover?: boolean;
  /** Set the cover opacity. */
  onCoverOpacityChange?: (opacity: number) => void;
  /** Toggle the cover backdrop. */
  onToggleCover?: () => void;
  /** Toggle inline chapter editing. */
  onToggleEdit?: () => void;
  /** Save inline chapter edits. */
  onSaveChapter?: () => void;
  /** Cancel inline chapter edits. */
  onCancelEdit?: () => void;
  /** Change the chapter status. */
  onStatusChange?: (status: ChapterStatus | string) => void;
  /** Delete the chapter. */
  onDelete?: () => void;
}

/**
 * Secondary action bar for the chapter page.
 * Reader actions are available to everyone; editing actions are author-only.
 */
export function ChapterAuthorBar({
  isAuthor,
  status,
  isEditing = false,
  isDirty = false,
  mutating = false,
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
}: ChapterAuthorBarProps) {
  const statusLabel =
    status === "draft"
      ? "Draft"
      : status === "archived"
      ? "Archived"
      : "Published";

  return (
    <div className="sticky top-16 z-40 bg-zinc-950 text-white border-b border-zinc-800">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-12 flex items-center justify-between gap-3">
        <div className="flex items-center gap-1">
          <Button
            size="sm"
            variant="ghost"
            className="text-zinc-300 hover:text-white hover:bg-zinc-800 gap-1.5"
            title="Upvote chapter (coming soon)"
          >
            <ArrowUp className="h-4 w-4" />
            <span className="text-xs">Upvote</span>
          </Button>

          <Button
            size="sm"
            variant="ghost"
            className="text-zinc-300 hover:text-white hover:bg-zinc-800"
            title="Bookmark book (coming soon)"
            aria-label="Bookmark"
          >
            <Bookmark className="h-4 w-4" />
          </Button>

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
                  <span className="text-xs tabular-nums">
                    {coverOpacity}%
                  </span>
                </Button>
              </DropdownMenuTrigger>

              <DropdownMenuContent align="start" className="w-56">
                <DropdownMenuLabel className="text-xs text-zinc-500 uppercase tracking-wider">
                  Cover Opacity
                </DropdownMenuLabel>

                <DropdownMenuSeparator />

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

        {isAuthor && (
          <div className="flex items-center gap-1.5">
            {isEditing ? (
              <>
                <Button
                  size="sm"
                  variant="ghost"
                  className="text-emerald-400 hover:text-emerald-300 hover:bg-emerald-500/10 gap-1.5"
                  onClick={onSaveChapter}
                  disabled={!isDirty || mutating}
                  title="Save changes"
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
                  disabled={mutating}
                  title="Cancel edit"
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

            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  size="sm"
                  variant="ghost"
                  className="text-zinc-300 hover:text-white hover:bg-zinc-800 gap-1.5"
                  disabled={mutating || isEditing}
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
        )}
      </div>
    </div>
  );
}
