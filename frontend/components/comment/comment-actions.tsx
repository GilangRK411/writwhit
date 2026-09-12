"use client";

import { useState } from "react";
import {
  ThumbsUp,
  MoreHorizontal,
  Trash2,
  Loader2,
} from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";

interface CommentActionsProps {
  isOwner: boolean;
  likeCount?: number;
  hasLiked?: boolean;
  likePending?: boolean;
  onToggleLike?: () => void;
  deleting?: boolean;
  onDelete?: () => void;
}

export function CommentActions({
  isOwner,
  likeCount = 0,
  hasLiked = false,
  likePending = false,
  onToggleLike,
  deleting = false,
  onDelete,
}: CommentActionsProps) {
  return (
    <div className="flex flex-col items-center gap-1 shrink-0 self-stretch">
      {/* Kebab menu - top */}
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            className="flex items-center justify-center h-7 w-7 rounded-md text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
            aria-label="Comment actions"
          >
            <MoreHorizontal className="h-4 w-4" />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-44">
          {isOwner ? (
            <DropdownMenuItem
              variant="destructive"
              onSelect={(e) => {
                e.preventDefault();
                onDelete?.();
              }}
              disabled={deleting}
              className="gap-2 cursor-pointer"
            >
              {deleting ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Trash2 className="h-4 w-4" />
              )}
              Delete Comment
            </DropdownMenuItem>
          ) : (
            <div className="px-3 py-3 text-center text-xs text-zinc-400 dark:text-zinc-500">
              No actions available
            </div>
          )}
        </DropdownMenuContent>
      </DropdownMenu>

      {/* Like button */}
      <button
        type="button"
        onClick={(e) => {
          e.preventDefault();
          if (!likePending) onToggleLike?.();
        }}
        disabled={likePending}
        className={cn(
          "flex flex-col items-center justify-center gap-0.5 h-7 w-7 rounded-md transition-colors",
          hasLiked
            ? "text-orange-500"
            : "text-zinc-400 hover:text-orange-500 hover:bg-zinc-100 dark:hover:bg-zinc-800",
          likePending && "opacity-60 cursor-wait"
        )}
        aria-label={hasLiked ? "Unlike comment" : "Like comment"}
        aria-pressed={hasLiked}
        title={hasLiked ? "Unlike" : "Like"}
      >
        {likePending ? (
          <Loader2 className="h-4 w-4 animate-spin" />
        ) : (
          <ThumbsUp
            className={cn(
              "h-4 w-4",
              hasLiked && "fill-orange-500"
            )}
          />
        )}
        {likeCount > 0 && (
          <span className="text-[10px] font-medium tabular-nums leading-none">
            {likeCount}
          </span>
        )}
      </button>
    </div>
  );
}
