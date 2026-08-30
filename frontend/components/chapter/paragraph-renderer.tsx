"use client";

import { memo } from "react";
import { ImageIcon, StickyNote } from "lucide-react";
import type { ParagraphResponse } from "@/types/api";

interface ParagraphRendererProps {
  paragraph: ParagraphResponse;
}

function ParagraphRendererInner({ paragraph }: ParagraphRendererProps) {
  const { type, content } = paragraph;

  switch (type) {
    case "narration":
      // Default narrative voice — a relaxed, readable paragraph.
      return (
        <p className="text-[17px] leading-[1.8] text-zinc-800 dark:text-zinc-200 whitespace-pre-line break-words">
          {content}
        </p>
      );

    case "dialogue":
      // Spoken words — quoted, accent-tinted left border, slightly larger.
      return (
        <blockquote className="border-l-4 border-orange-400 dark:border-orange-500/60 pl-4 py-0.5 my-1">
          <p className="text-[17px] leading-[1.7] text-zinc-900 dark:text-zinc-100 italic whitespace-pre-line break-words">
            {content}
          </p>
        </blockquote>
      );

    case "action":
      // Stage-direction-style description — italic + muted.
      return (
        <p className="text-[15px] leading-[1.7] text-zinc-500 dark:text-zinc-400 italic whitespace-pre-line break-words">
          {content}
        </p>
      );

    case "scene_break":
      // Scene transition — a centered divider. If the backend supplied a label (rare), render it centered above the rule.
      return (
        <div className="flex flex-col items-center gap-2 my-8 select-none">
          {content ? (
            <span className="text-xs uppercase tracking-[0.3em] text-zinc-400 dark:text-zinc-500 font-medium">
              {content}
            </span>
          ) : null}
          <div className="flex items-center gap-3 w-full max-w-xs">
            <span className="h-px flex-1 bg-zinc-200 dark:bg-zinc-700" />
            <span className="text-zinc-300 dark:text-zinc-600 text-lg leading-none">
              ✦
            </span>
            <span className="h-px flex-1 bg-zinc-200 dark:bg-zinc-700" />
          </div>
        </div>
      );

    case "note":
      // Author/reader note — boxed, icon'd, distinct from narrative.
      return (
        <div className="rounded-lg border border-amber-200 dark:border-amber-900/50 bg-amber-50/60 dark:bg-amber-950/20 p-4 my-2">
          <div className="flex items-start gap-2.5">
            <StickyNote className="h-4 w-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
            <div className="flex flex-col gap-1 min-w-0">
              <span className="text-[11px] uppercase tracking-wider font-semibold text-amber-700 dark:text-amber-400">
                Note
              </span>
              <p className="text-sm leading-relaxed text-amber-900 dark:text-amber-200 whitespace-pre-line break-words">
                {content}
              </p>
            </div>
          </div>
        </div>
      );

    case "image":
      if (!content) {
        return (
          <div className="flex flex-col items-center justify-center gap-2 my-4 py-10 rounded-lg border border-dashed border-zinc-200 dark:border-zinc-800 text-zinc-400 dark:text-zinc-500">
            <ImageIcon className="h-8 w-8" />
            <span className="text-xs">Illustration unavailable</span>
          </div>
        );
      }
      return (
        <figure className="my-4 flex flex-col items-center">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={content}
            alt="Chapter illustration"
            loading="lazy"
            className="max-w-full h-auto rounded-lg border border-zinc-200 dark:border-zinc-800 shadow-sm"
          />
        </figure>
      );

    default:
      return (
        <p className="text-[17px] leading-[1.8] text-zinc-800 dark:text-zinc-200 whitespace-pre-line break-words">
          {content}
        </p>
      );
  }
}

export const ParagraphRenderer = memo(ParagraphRendererInner);
