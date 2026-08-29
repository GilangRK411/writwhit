"use client";

import { MessageSquare, Star } from "lucide-react";
import { CommentList } from "@/components/book/comment-list";
import { RatingSection } from "@/components/book/rating-section";

interface CommentsAndRatingProps {
  bookId: string;
}

/**
 * Combined Comments + Rating section — rendered inside the "Comments & Rating"
 * tab on the book detail page.
 */
export function CommentsAndRating({ bookId }: CommentsAndRatingProps) {
  return (
    <div className="flex flex-col gap-6">
      {/* Comments */}
      <CommentList bookId={bookId} />

      {/* Rating */}
      <RatingSection bookId={bookId} />
    </div>
  );
}
