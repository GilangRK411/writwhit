"use client";

import Link from "next/link";
import { motion } from "framer-motion";
import {
  BookOpen,
  Bookmark,
  Heart,
  CheckCircle2,
  Clock,
  Pencil,
  PenSquare,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { BookStats } from "@/components/book/book-stats";
import { useAuthStore } from "@/stores/auth-store";
import type { BookResponse } from "@/types/api";

function categoryList(book: BookResponse): string[] {
  if (!book.categories) return [];
  return book.categories.map((c) => (typeof c === "string" ? c : c.name));
}

function tagList(book: BookResponse): string[] {
  if (!book.tags) return [];
  return book.tags.map((t) => (typeof t === "string" ? t : t.name));
}

/**
 * Resolve the cover styling for the book.
 *
 * - If `book.cover_gradient` is set → use it as Tailwind gradient classes
 *   (e.g. "from-orange-400 to-rose-500" → `bg-gradient-to-br from-orange-400 to-rose-500`).
 * - Else if `book.cover_url` starts with "linear-gradient" → use as CSS
 *   background-image.
 * - Else if `book.cover_url` looks like a URL → use as background-image
 *   (cover sizing + center position).
 * - Otherwise → default `from-orange-400 to-rose-500` gradient.
 */
function resolveCover(book: BookResponse): {
  className: string;
  style: React.CSSProperties;
} {
  if (book.cover_gradient) {
    return {
      className: `bg-gradient-to-br ${book.cover_gradient}`,
      style: {},
    };
  }
  if (book.cover_url) {
    if (book.cover_url.startsWith("linear-gradient")) {
      return { className: "", style: { backgroundImage: book.cover_url } };
    }
    // Looks like a URL → use as cover image.
    return {
      className: "",
      style: {
        backgroundImage: `url(${book.cover_url})`,
        backgroundSize: "cover",
        backgroundPosition: "center",
      },
    };
  }
  // Default fallback.
  return { className: "bg-gradient-to-br from-orange-400 to-rose-500", style: {} };
}

interface BookHeroProps {
  book: BookResponse;
  /** When true (current user is the book's author), show Edit + Like instead of the reader action row. */
  isAuthor?: boolean;
}

export function BookHero({ book, isAuthor = false }: BookHeroProps) {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const cover = resolveCover(book);

  const categories = categoryList(book);
  const tags = tagList(book);

  const authorDisplayName = book.author_name || book.author_username || "Unknown";
  const authorInitials = authorDisplayName.slice(0, 2).toUpperCase();

  // Reader-facing auth-gated actions render as a Link to /login when the
  // user is logged out (one consistent behavior — never a half-working
  // state). When authenticated, show a Button that surfaces a "coming
  // soon" toast since the like/bookmark backend endpoints land in Phase 2.
  const renderActionButton = (
    label: string,
    icon: React.ReactNode,
    variant: "default" | "outline"
  ) => {
    if (!isAuthenticated) {
      return (
        <Button
          asChild
          variant={variant}
          className="hover:-translate-y-0.5 transition-all"
        >
          <Link href="/login">
            {icon}
            {label}
          </Link>
        </Button>
      );
    }
    return (
      <Button
        variant={variant}
        className="hover:-translate-y-0.5 transition-all"
        onClick={() =>
          toast.info(`${label} is coming soon`, {
            description:
              "We're still wiring up the engagement backend. Check back shortly.",
          })
        }
      >
        {icon}
        {label}
      </Button>
    );
  };

  // Like button — used by both author + reader views (auth-gated toast).
  // For an unauthenticated reader, it renders as a Link to /login.
  const likeButton = !isAuthenticated ? (
    <Button
      asChild
      variant="outline"
      className="hover:-translate-y-0.5 transition-all"
    >
      <Link href="/login">
        <Heart className="h-4 w-4" />
        Like
      </Link>
    </Button>
  ) : (
    <Button
      variant="outline"
      className="hover:-translate-y-0.5 transition-all"
      onClick={() =>
        toast.info("Like is coming soon", {
          description:
            "We're still wiring up the engagement backend. Check back shortly.",
        })
      }
    >
      <Heart className="h-4 w-4" />
      Like
    </Button>
  );

  return (
    <section
      className="border-b border-zinc-200 dark:border-zinc-800 bg-gradient-to-b from-zinc-50 to-white dark:from-zinc-900 dark:to-zinc-950"
      aria-label={`Book details for ${book.title}`}
    >
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12 lg:py-16">
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: "-60px" }}
          transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
          className="flex flex-col sm:flex-row gap-6 sm:gap-8 lg:gap-12"
        >
          {/* Cover */}
          <div className="shrink-0 mx-auto sm:mx-0 w-48 sm:w-56 lg:w-60">
            <div
              className={`relative aspect-[3/4] w-full rounded-xl overflow-hidden shadow-xl shadow-zinc-900/10 dark:shadow-black/40 ring-1 ring-zinc-200 dark:ring-zinc-800 ${cover.className}`}
              style={cover.style}
              aria-hidden
            >
              <div className="absolute inset-0 bg-gradient-to-t from-black/50 via-transparent to-transparent" />
              {book.is_completed && (
                <Badge className="absolute top-3 left-3 bg-white/90 text-zinc-900 hover:bg-white/90 border-0 backdrop-blur-sm">
                  <CheckCircle2 className="h-3 w-3" />
                  Completed
                </Badge>
              )}
              {!book.is_completed && (
                <Badge className="absolute top-3 left-3 bg-white/90 text-orange-600 hover:bg-white/90 border-0 backdrop-blur-sm">
                  <Clock className="h-3 w-3" />
                  Ongoing
                </Badge>
              )}
            </div>
          </div>

          {/* Info */}
          <div className="flex-1 flex flex-col gap-4 min-w-0">
            {/* Categories + status badges */}
            {categories.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {categories.map((c) => (
                  <Badge
                    key={c}
                    variant="secondary"
                    className="bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 font-normal"
                  >
                    {c}
                  </Badge>
                ))}
              </div>
            )}

            {/* Title */}
            <h1 className="text-3xl sm:text-4xl lg:text-5xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50 leading-tight">
              {book.title}
            </h1>

            {/* Author row */}
            <div className="flex items-center gap-3">
              <Avatar>
                <AvatarFallback className="bg-orange-100 text-orange-700 dark:bg-orange-500/20 dark:text-orange-400 text-xs font-semibold">
                  {authorInitials}
                </AvatarFallback>
              </Avatar>
              <div className="flex flex-col">
                <span className="text-xs text-zinc-500 dark:text-zinc-400">
                  by
                </span>
                {book.author_username ? (
                  <Link
                    href={`/users/${book.author_username}`}
                    className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 hover:text-orange-600 dark:hover:text-orange-500 transition-colors"
                  >
                    {authorDisplayName}
                    <span className="ml-1 font-normal text-zinc-500 dark:text-zinc-400">
                      @{book.author_username}
                    </span>
                  </Link>
                ) : (
                  <span className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                    {authorDisplayName}
                  </span>
                )}
              </div>
            </div>

            {/* Stats */}
            <BookStats book={book} />

            {/* Description */}
            {book.description && (
              <p className="text-base text-zinc-700 dark:text-zinc-300 leading-relaxed whitespace-pre-line line-clamp-6">
                {book.description}
              </p>
            )}

            {/* Action buttons */}
            <div className="flex flex-wrap items-center gap-3 pt-2">
              {isAuthor ? (
                <>
                  {/* Author view: Edit (placeholder URL) + Like */}
                  <Button
                    asChild
                    className="bg-orange-500 hover:bg-orange-600 text-white hover:-translate-y-0.5 hover:shadow-lg hover:shadow-orange-500/30 transition-all"
                  >
                    <Link href={`/books/${book.id}/edit`}>
                      <Pencil className="h-4 w-4" />
                      Edit
                    </Link>
                  </Button>
                  {likeButton}
                </>
              ) : (
                <>
                  {/* Reader view: Read Now + Bookmark + Like (+ Write Your Own if authed) */}
                  <Button asChild className="bg-orange-500 hover:bg-orange-600 text-white hover:-translate-y-0.5 hover:shadow-lg hover:shadow-orange-500/30 transition-all">
                    <a href="#chapters">
                      <BookOpen className="h-4 w-4" />
                      Read Now
                    </a>
                  </Button>

                  {renderActionButton(
                    "Bookmark",
                    <Bookmark className="h-4 w-4" />,
                    "outline"
                  )}

                  {likeButton}

                  {isAuthenticated && (
                    <Button asChild variant="ghost" className="hover:-translate-y-0.5 transition-all">
                      <Link href="/">
                        <PenSquare className="h-4 w-4" />
                        Write Your Own
                      </Link>
                    </Button>
                  )}
                </>
              )}
            </div>

            {/* Tags */}
            {tags.length > 0 && (
              <div className="flex flex-wrap gap-2 pt-2 text-sm">
                {tags.map((t) => (
                  <span
                    key={t}
                    className="text-zinc-500 dark:text-zinc-400 hover:text-orange-600 dark:hover:text-orange-500 transition-colors cursor-default"
                  >
                    #{t}
                  </span>
                ))}
              </div>
            )}
          </div>
        </motion.div>
      </div>
    </section>
  );
}
