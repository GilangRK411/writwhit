"use client";

import { Sparkles, PanelRightClose, PanelRightOpen } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { buildBookPath } from "@/lib/router";
import type { BookResponse } from "@/types/api";

// ─── Dummy data ──────────────────────────────────────────────────────────
// Mirrors the BookResponse shape (subset of fields actually rendered).
// Gradient covers keep cards visually distinct without external image assets.

function gradientCover(gradient: string) {
  return { cover_gradient: gradient } as Pick<BookResponse, "cover_gradient">;
}

const DUMMY_RECOMMENDATIONS: Array<{
  id: string;
  title: string;
  author_name: string;
  author_username: string | null;
  description: string | null;
  cover_gradient: string;
  rating_avg: number | null;
  rating_count: number | null;
  like_count: number | null;
  chapter_count: number | null;
  is_completed: boolean;
}> = [
  {
    id: "dummy-book-1",
    title: "Whispers of the Crimson Tide",
    author_name: "Elara Vance",
    author_username: "elara_v",
    description: "A tale of secrets buried beneath the rising tide.",
    cover_gradient: "from-rose-400 via-red-400 to-orange-400",
    rating_avg: 4.7,
    rating_count: 1284,
    like_count: 3200,
    chapter_count: 42,
    is_completed: false,
  },
  {
    id: "dummy-book-2",
    title: "The Last Cartographer",
    author_name: "Mikael Reyes",
    author_username: "mreyes",
    description: "Mapping the edges of a world that forgot itself.",
    cover_gradient: "from-emerald-400 via-teal-400 to-cyan-400",
    rating_avg: 4.5,
    rating_count: 890,
    like_count: 1850,
    chapter_count: 28,
    is_completed: true,
  },
  {
    id: "dummy-book-3",
    title: "Ember & Ash",
    author_name: "Yuki Tanaka",
    author_username: "yukit",
    description: "Two siblings, one flame, and a kingdom on the brink.",
    cover_gradient: "from-amber-400 via-orange-500 to-red-500",
    rating_avg: 4.8,
    rating_count: 2103,
    like_count: 5400,
    chapter_count: 56,
    is_completed: false,
  },
  {
    id: "dummy-book-4",
    title: "Salt and Stardust",
    author_name: "Niamh O'Brien",
    author_username: null,
    description: "A lighthouse keeper hears the sea sing back.",
    cover_gradient: "from-indigo-400 via-violet-400 to-fuchsia-400",
    rating_avg: 4.3,
    rating_count: 412,
    like_count: 720,
    chapter_count: 19,
    is_completed: false,
  },
  {
    id: "dummy-book-5",
    title: "The Hollow Crown Heir",
    author_name: "Rafael Costa",
    author_username: "rafaelc",
    description: "A forgotten prince returns to a changed throne.",
    cover_gradient: "from-slate-500 via-zinc-600 to-neutral-700",
    rating_avg: 4.6,
    rating_count: 1677,
    like_count: 4100,
    chapter_count: 34,
    is_completed: true,
  },
];

function formatNumber(n?: number | null) {
  if (n == null) return "0";
  if (n >= 1000) return `${(n / 1000).toFixed(1).replace(/\.0$/, "")}k`;
  return String(n);
}

function CompactBookCard({
  book,
}: {
  book: (typeof DUMMY_RECOMMENDATIONS)[number];
}) {
  return (
    <a
      href={book.id ? buildBookPath(book.id) : "#"}
      className="group flex gap-3 rounded-lg p-2 -mx-2 transition-colors hover:bg-zinc-50 dark:hover:bg-zinc-900/60"
      aria-label={`Open ${book.title}`}
    >
      {/* Cover thumbnail — gradient from the book's cover_gradient */}
      <div
        className={`shrink-0 h-16 w-12 rounded-md bg-gradient-to-br ${book.cover_gradient} shadow-sm ring-1 ring-black/5 dark:ring-white/10`}
        aria-hidden
      />

      {/* Title + author + stats */}
      <div className="flex-1 min-w-0 flex flex-col gap-1 py-0.5">
        <h4 className="text-sm font-medium text-zinc-900 dark:text-zinc-100 line-clamp-2 leading-snug group-hover:text-orange-600 dark:group-hover:text-orange-400 transition-colors">
          {book.title}
        </h4>
        <span className="text-xs text-zinc-500 dark:text-zinc-400 truncate">
          by {book.author_name}
        </span>
        <div className="flex items-center gap-2 text-[11px] text-zinc-400 dark:text-zinc-500 mt-0.5">
          {book.rating_avg != null && (
            <span>
              ★ {book.rating_avg.toFixed(1)}
              <span className="text-zinc-300 dark:text-zinc-600">
                {" "}
                ({formatNumber(book.rating_count)})
              </span>
            </span>
          )}
          {book.chapter_count != null && (
            <span>· {book.chapter_count} ch</span>
          )}
        </div>
      </div>
    </a>
  );
}

interface BookRecommendationsProps {
  /** Controlled visibility — hoisted to the parent (chapter-view) so the
   *  main content column can widen when this sidebar is hidden. */
  visible: boolean;
  /** Toggle the visibility. */
  onToggle: (visible: boolean) => void;
}

export function BookRecommendations({
  visible,
  onToggle,
}: BookRecommendationsProps) {
  // Collapsed state: render a small floating "show" button so the user can
  // re-open the sidebar without hunting for a trigger. The button is sticky
  // + small so it doesn't compete with the reading flow.
  if (!visible) {
    return (
      <aside
        className="hidden xl:flex sticky top-20 self-start shrink-0"
        aria-label="Book recommendations (hidden)"
      >
        <Button
          size="sm"
          variant="ghost"
          className="text-zinc-400 dark:text-zinc-500 hover:text-orange-600 dark:hover:text-orange-400 px-2 py-1.5 h-auto"
          onClick={() => onToggle(true)}
          aria-label="Show recommendations"
          title="Show recommendations"
        >
          <PanelRightOpen className="h-4 w-4" />
        </Button>
      </aside>
    );
  }

  return (
    <aside
      className="hidden xl:flex flex-col gap-3 sticky top-20 self-start w-60 shrink-0"
      aria-label="Book recommendations"
    >
      {/* Section header + toggle button (hide) */}
      <div className="flex items-center justify-between px-1 py-1">
        <div className="flex items-center gap-1.5">
          <Sparkles className="h-3.5 w-3.5 text-orange-500" />
          <span className="text-[11px] uppercase tracking-wider font-semibold text-zinc-400 dark:text-zinc-500">
            You might like
          </span>
        </div>
        <Button
          size="sm"
          variant="ghost"
          className="text-zinc-400 dark:text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100 px-1.5 py-1 h-auto"
          onClick={() => onToggle(false)}
          aria-label="Hide recommendations"
          title="Hide recommendations"
        >
          <PanelRightClose className="h-4 w-4" />
        </Button>
      </div>

      {/* Disclaimer — dummy data badge */}
      <div className="px-1">
        <Badge
          variant="outline"
          className="text-[9px] h-4 font-normal uppercase tracking-wider border-zinc-200 dark:border-zinc-800 text-zinc-400 dark:text-zinc-500"
        >
          Recommendations coming soon
        </Badge>
      </div>

      {/* Recommendation cards */}
      <div className="flex flex-col gap-0.5">
        {DUMMY_RECOMMENDATIONS.map((book) => (
          <CompactBookCard key={book.id} book={book} />
        ))}
      </div>
    </aside>
  );
}
