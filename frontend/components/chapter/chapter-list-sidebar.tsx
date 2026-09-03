"use client";

import { useState } from "react";
import { List, FileText, Plus, Loader2, Send, X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { buildChapterPath } from "@/lib/router";
import type { ChapterResponse } from "@/types/api";

interface ChapterListSidebarProps {
  chapters: ChapterResponse[];
  currentChapterId: string;
  onCreateChapter?: (title: string) => void;
  createPending?: boolean;
}

function formatChapterStatus(status?: string): string | null {
  if (!status || status === "published") return null;
  return status.charAt(0).toUpperCase() + status.slice(1);
}

export function ChapterListSidebar({
  chapters,
  currentChapterId,
  onCreateChapter,
  createPending = false,
}: ChapterListSidebarProps) {
  const [showForm, setShowForm] = useState(false);
  const [title, setTitle] = useState("");

  const sorted = chapters
    .slice()
    .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));

  function handleSubmit() {
    const trimmed = title.trim();
    if (!trimmed || createPending) return;
    onCreateChapter?.(trimmed);
    setTitle("");
    setShowForm(false);
  }

  function handleCancel() {
    setTitle("");
    setShowForm(false);
  }

  return (
    <aside
      className="hidden lg:flex flex-col gap-3 sticky top-32 self-start w-56 shrink-0 max-h-[calc(100vh-9rem)]"
      aria-label="Chapter list (owner)"
    >
      {/* Section header */}
      <div className="flex items-center gap-1.5 px-2 py-1">
        <List className="h-3.5 w-3.5 text-orange-500" />
        <span className="text-[11px] uppercase tracking-wider font-semibold text-zinc-400 dark:text-zinc-500">
          Chapters
        </span>
        <Badge
          variant="outline"
          className="ml-auto text-[9px] h-4 font-normal border-zinc-200 dark:border-zinc-800 text-zinc-400 dark:text-zinc-500"
        >
          {sorted.length}
        </Badge>
      </div>

      {/* Chapter list — scrollable if the book has many chapters */}
      <nav className="flex flex-col gap-0.5 overflow-y-auto pr-1 -mr-1 no-scrollbar">
        {sorted.length === 0 ? (
          <p className="text-xs text-zinc-400 dark:text-zinc-500 px-2 py-4">
            No chapters yet.
          </p>
        ) : (
          sorted.map((chapter, index) => {
            const isActive = chapter.id === currentChapterId;
            const statusLabel = formatChapterStatus(
              typeof chapter.status === "string" ? chapter.status : undefined
            );

            return (
              <a
                key={chapter.id}
                href={chapter.id ? buildChapterPath(chapter.id) : "#"}
                className={`group flex items-center gap-2.5 rounded-lg px-2.5 py-2 transition-colors no-underline ${
                  isActive
                    ? "bg-orange-50 dark:bg-orange-500/10 text-orange-700 dark:text-orange-400"
                    : "text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-900/60"
                }`}
                aria-current={isActive ? "page" : undefined}
                title={chapter.title}
              >
                {/* Order number */}
                <span
                  className={`shrink-0 flex items-center justify-center w-7 h-7 rounded-md text-xs font-semibold tabular-nums ${
                    isActive
                      ? "bg-orange-100 dark:bg-orange-500/20 text-orange-700 dark:text-orange-400"
                      : "bg-zinc-100 dark:bg-zinc-900 text-zinc-500 dark:text-zinc-400 group-hover:bg-zinc-200 dark:group-hover:bg-zinc-800"
                  }`}
                >
                  {String(chapter.order ?? index + 1).padStart(2, "0")}
                </span>

                {/* Title + status */}
                <span className="flex-1 min-w-0 flex flex-col gap-0.5">
                  <span className="text-sm font-medium line-clamp-1 leading-snug">
                    {chapter.title}
                  </span>
                  {statusLabel && (
                    <span className="text-[10px] uppercase tracking-wider text-zinc-400 dark:text-zinc-500">
                      {statusLabel}
                    </span>
                  )}
                </span>

                {/* Active indicator */}
                {isActive ? (
                  <FileText className="h-3.5 w-3.5 shrink-0 text-orange-500" />
                ) : null}
              </a>
            );
          })
        )}
      </nav>

      {/* Add new chapter. */}
      <div className="pt-1 border-t border-zinc-200 dark:border-zinc-800">
        {showForm ? (
          <div className="flex flex-col gap-2 pt-2">
            <Input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              disabled={createPending}
              placeholder="Chapter title..."
              className="text-sm h-8"
              autoFocus
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  handleSubmit();
                } else if (e.key === "Escape") {
                  handleCancel();
                }
              }}
            />
            <div className="flex items-center gap-1.5">
              <Button
                size="sm"
                className="h-7 px-2 text-xs bg-orange-500 hover:bg-orange-600 text-white"
                onClick={handleSubmit}
                disabled={createPending || !title.trim()}
              >
                {createPending ? (
                  <Loader2 className="h-3 w-3 animate-spin" />
                ) : (
                  <Send className="h-3 w-3" />
                )}
                Add
              </Button>
              <Button
                size="sm"
                variant="ghost"
                className="h-7 px-2 text-xs text-zinc-500"
                onClick={handleCancel}
                disabled={createPending}
              >
                <X className="h-3 w-3" />
                Cancel
              </Button>
            </div>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setShowForm(true)}
            className="flex items-center gap-2 w-full px-2.5 py-2 rounded-lg text-sm text-zinc-500 hover:text-orange-600 dark:hover:text-orange-400 hover:bg-zinc-100 dark:hover:bg-zinc-900/60 transition-colors"
          >
            <span className="shrink-0 flex items-center justify-center w-7 h-7 rounded-md bg-zinc-100 dark:bg-zinc-900 text-zinc-400 group-hover:bg-zinc-200 dark:group-hover:bg-zinc-800">
              <Plus className="h-3.5 w-3.5" />
            </span>
            <span className="font-medium">New Chapter</span>
          </button>
        )}
      </div>
    </aside>
  );
}
