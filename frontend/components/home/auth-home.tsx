"use client";

import type { UserResponse } from "@/types/api";
import { ContinueReadingRow } from "@/components/home/continue-reading-row";
import { FeaturedHero } from "@/components/home/featured-hero";
import { BookCarousel } from "@/components/home/book-carousel";
import { LazyBookCarousel } from "@/components/home/lazy-book-carousel";
import { HomeSidebar } from "@/components/home/home-sidebar";
import {
  getTrendingBooks,
  getPopularBooks,
  getNewBooks,
  getTopRatedBooks,
} from "@/lib/api/books";

// ─── AuthHome ──────────────────────────────────────────────────────────────

interface AuthHomeProps {
  user: UserResponse | null;
}

function getGreeting(): string {
  const hour = new Date().getHours();
  if (hour >= 5 && hour < 11) return "Good morning";
  if (hour < 18) return "Good afternoon";
  return "Good evening";
}

export function AuthHome({ user }: AuthHomeProps) {
  const displayName = user?.display_name || user?.username || "Reader";
  const greeting = getGreeting();

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 lg:px-8 lg:py-10">
      <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_300px] lg:gap-10 xl:gap-12">
        {/* ── Main feed ── */}
        <div className="flex min-w-0 flex-col gap-10 sm:gap-12">
          {/* Permanent greeting — replaces the 1.5s disappearing toast */}
          <header>
            <h1 className="text-2xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50 sm:text-3xl">
              {greeting}, {displayName}
            </h1>
            <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">
              Ready for your next chapter? Here&apos;s what&apos;s happening on WritWhit today.
            </p>
          </header>

          {/* ── Initial load ── */}
          <ContinueReadingRow />

          <FeaturedHero
            title="Trending Now"
            subtitle="What's heating up right now"
            queryFn={getTrendingBooks}
            queryKey={["books", "trending"]}
          />

          <div id="popular" className="scroll-mt-24">
            <BookCarousel
              title="Popular"
              subtitle="Most read this week"
              queryFn={getPopularBooks}
              queryKey={["books", "popular"]}
            />
          </div>

          {/* ── Lazy load (fire when scrolled into view) ── */}
          <LazyBookCarousel
            title="New Releases"
            subtitle="Fresh off the press"
            queryFn={getNewBooks}
            queryKey={["books", "new"]}
          />

          <LazyBookCarousel
            title="Top Rated"
            subtitle="Highest rated by readers"
            queryFn={getTopRatedBooks}
            queryKey={["books", "top-rated"]}
          />
        </div>

        {/* ── Sidebar — in-flow, sticky, no longer floating at the edge ── */}
        <HomeSidebar user={user} />
      </div>
    </div>
  );
}
