"use client";

import { Eye, FileText } from "lucide-react";
import { buildBookPath } from "@/lib/router";
import type { BookResponse } from "@/types/api";

// ─── MetaCard ─────────────────────────────────────────────────────────────
function formatCount(n?: number): string {
  if (!n && n !== 0) return "0";
  if (n >= 1000) return `${(n / 1000).toFixed(1).replace(/\.0$/, "")}K`;
  return String(n);
}

function firstTag(book: BookResponse): string {
  if (book.categories && book.categories.length > 0) {
    const c = book.categories[0];
    return typeof c === "string" ? c : c.name || "";
  }
  if (book.tags && book.tags.length > 0) {
    const t = book.tags[0];
    return typeof t === "string" ? t : t.name || "";
  }
  return "";
}

export function MetaCard({ book }: { book: BookResponse }) {
  const href = book.id ? buildBookPath(book.id) : "#";
  const tag = firstTag(book);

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
      className="shrink-0 w-20 sm:w-24 group snap-start flex flex-col gap-1"
      aria-label={book.title}
    >
      {/* Cover */}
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
            <FileText className="h-5 w-5" />
          </div>
        )}
      </div>

      {/* Genre tag (lowercase, per reference design) */}
      {tag && (
        <span className="text-[10px] text-zinc-500 dark:text-zinc-400 lowercase truncate leading-tight">
          {tag}
        </span>
      )}

      {/* Read count with eye icon (social proof) */}
      <span className="text-[10px] text-zinc-400 dark:text-zinc-500 flex items-center gap-0.5 leading-tight">
        <Eye className="h-2.5 w-2.5 shrink-0" />
        {formatCount(book.view_count)}
      </span>
    </a>
  );
}
