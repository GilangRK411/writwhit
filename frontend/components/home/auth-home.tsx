"use client";

import type { UserResponse } from "@/types/api";
import { WelcomeHeader } from "@/components/home/welcome-header";
import { ContinueReadingRow } from "@/components/home/continue-reading-row";
import { BookCarousel } from "@/components/home/book-carousel";
import { LazyBookCarousel } from "@/components/home/lazy-book-carousel";
import { BentoGrid, LazyBentoGrid } from "@/components/home/bento-grid";
import { HomeSidebar } from "@/components/home/home-sidebar";
import {
  getTrendingBooks,
  getPopularBooks,
  getHotBooks,
  getRisingBooks,
  getNewBooks,
  getTopRatedBooks,
  getDiscussedBooks,
  getFinishedBooks,
} from "@/lib/api/books";

// ─── AuthHome ──────────────────────────────────────────────────────────────

interface AuthHomeProps {
  user: UserResponse | null;
}

export function AuthHome({ user }: AuthHomeProps) {
  const displayName = user?.display_name || user?.username || "Reader";

  return (
    <>
      <WelcomeHeader displayName={displayName} />

      {/* Main feed. */}
      <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-6 flex flex-col gap-3">
        {/* ── Initial load (3 sections — fire on mount) ── */}
        <ContinueReadingRow />

        {/* Bento grid — complex magazine-style layout with diverse card sizes */}
        <BentoGrid
          title="Trending Now"
          subtitle="What's heating up right now"
          queryFn={getTrendingBooks}
          queryKey={["books", "trending"]}
        />

        <BookCarousel
          title="Popular"
          subtitle="Most read this week"
          queryFn={getPopularBooks}
          queryKey={["books", "popular"]}
          variant="cover"
        />

        {/* ── Lazy load (6 sections — fire when scrolled into view) ── */}
        <LazyBookCarousel
          title="Hot"
          subtitle="Can't-put-down reads"
          queryFn={getHotBooks}
          queryKey={["books", "hot"]}
          variant="cover"
        />

        <LazyBookCarousel
          title="Rising Stars"
          subtitle="Newcomers gaining traction"
          queryFn={getRisingBooks}
          queryKey={["books", "rising"]}
          variant="meta"
        />

        <LazyBookCarousel
          title="New Releases"
          subtitle="Fresh off the press"
          queryFn={getNewBooks}
          queryKey={["books", "new"]}
          variant="meta"
        />

        {/* Bento grid (lazy) — diverse card sizes for visual variety */}
        <LazyBentoGrid
          title="Top Rated"
          subtitle="Highest rated by readers"
          queryFn={getTopRatedBooks}
          queryKey={["books", "top-rated"]}
        />

        <LazyBookCarousel
          title="Most Discussed"
          subtitle="Sparking the most conversations"
          queryFn={getDiscussedBooks}
          queryKey={["books", "discussed"]}
          variant="meta"
        />

        <LazyBookCarousel
          title="Finished"
          subtitle="What others are completing"
          queryFn={getFinishedBooks}
          queryKey={["books", "finished"]}
          variant="meta"
        />
      </div>

      {/* Right sidebar — fixed, doesn't shift main. xl+ only. */}
      <HomeSidebar user={user} />
    </>
  );
}
