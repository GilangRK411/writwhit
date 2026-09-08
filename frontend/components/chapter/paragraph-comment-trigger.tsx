"use client";

import { MessageSquare } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import {
  listParagraphComments,
  QK_PARAGRAPH_COMMENT_COUNT,
} from "@/lib/api/chapter";
import { cn } from "@/lib/utils";

interface ParagraphCommentTriggerProps {
  paragraphId: string;
  active: boolean;
  panelOpen: boolean;
  onOpen: () => void;
}

/** Compact count formatter: 999 → "999", 1200 → "1.2K", 15000 → "15K" */
function formatCount(n: number): string {
  if (n < 1000) return String(n);
  if (n < 10000) return (n / 1000).toFixed(1).replace(/\.0$/, "") + "K";
  return Math.floor(n / 1000) + "K";
}

export function ParagraphCommentTrigger({
  paragraphId,
  active,
  panelOpen,
  onOpen,
}: ParagraphCommentTriggerProps) {
  const { data: count } = useQuery({
    queryKey: QK_PARAGRAPH_COMMENT_COUNT(paragraphId),
    queryFn: async () => {
      const res = await listParagraphComments(paragraphId, 1, 1);
      return res.total ?? 0;
    },
    enabled: Boolean(paragraphId),
    staleTime: 30_000,
  });

  const disabled = panelOpen && !active;
  const displayCount = count ?? 0;

  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onOpen}
      aria-label={`Comments for this paragraph (${displayCount})`}
      aria-current={active}
      title={disabled ? "Close the current panel first" : `${displayCount} comments`}
      className={cn(
        "self-stretch shrink-0 w-9 sm:w-10",
        "flex flex-col items-center justify-center gap-1",
        "rounded-md border transition-colors",
        active
          ? "border-orange-300 bg-orange-50 text-orange-600 dark:bg-orange-500/10 dark:border-orange-500/30 dark:text-orange-400"
          : disabled
            ? "border-transparent opacity-40 cursor-not-allowed text-zinc-400 dark:text-zinc-600"
            : "border-transparent text-zinc-400 hover:text-orange-500 hover:border-orange-200 hover:bg-orange-50 dark:text-zinc-500 dark:hover:bg-orange-500/10 dark:hover:border-orange-500/20 dark:hover:text-orange-400"
      )}
    >
      <MessageSquare className="h-4 w-4" />
      {displayCount > 0 && (
        <span className="text-[10px] font-medium tabular-nums leading-none">
          {formatCount(displayCount)}
        </span>
      )}
    </button>
  );
}
