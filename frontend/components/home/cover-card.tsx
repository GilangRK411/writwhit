"use client";

import { FileText } from "lucide-react";
import { buildBookPath } from "@/lib/router";
import type { BookResponse } from "@/types/api";

// ─── CoverCard ────────────────────────────────────────────────────────────
export function CoverCard({ book }: { book: BookResponse }) {
  const href = book.id ? buildBookPath(book.id) : "#";

  let bgStyle: React.CSSProperties = {};
  let bgClass = "bg-gradient-to-br from-orange-400 to-rose-500";

  if (book.cover_gradient) {
    bgClass = `bg-gradient-to-br ${book.cover_gradient}`;
  } else if (book.cover_url) {
    if (book.cover_url.startsWith("linear-gradient")) {
      bgClass = "";
      bgStyle = { backgroundImage: book.cover_url };
    } else {
      bgClass = "";
      bgStyle = {
        backgroundImage: `url(${book.cover_url})`,
        backgroundSize: "cover",
        backgroundPosition: "center",
      };
    }
  }

  return (
    <a
      href={href}
      className="shrink-0 w-24 sm:w-28 group snap-start"
      aria-label={book.title}
    >
      <div
        className={`aspect-[2/3] rounded-md overflow-hidden shadow-sm bg-zinc-100 dark:bg-zinc-800 ${bgClass}`}
        style={bgStyle}
      >
        {book.cover_url && !book.cover_url.startsWith("linear-gradient") && !book.cover_gradient ? (
          <img
            src={book.cover_url}
            alt={book.title}
            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
            loading="lazy"
          />
        ) : null}
        {!book.cover_url && !book.cover_gradient && (
          <div className="w-full h-full flex items-center justify-center text-zinc-300 dark:text-zinc-600">
            <FileText className="h-6 w-6" />
          </div>
        )}
      </div>
    </a>
  );
}
