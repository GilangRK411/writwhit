"use client";

import { useState } from "react";
import { Star } from "lucide-react";
import { cn } from "@/lib/utils";

interface StarRatingProps {
  /** Current rating value (0-5). 0 means no rating. */
  value: number;
  /** Max stars (default 5). */
  max?: number;
  /** Interactive picker — calls onChange when a star is clicked/hovered. */
  interactive?: boolean;
  /** Callback when a star is clicked (interactive mode). */
  onChange?: (value: number) => void;
  /** Size variant: sm (small, display only), md (medium), lg (large, picker). */
  size?: "sm" | "md" | "lg";
  /** Disable interaction (e.g. while submitting). */
  disabled?: boolean;
  className?: string;
}

const SIZE_MAP = {
  sm: "h-3.5 w-3.5",
  md: "h-4 w-4",
  lg: "h-6 w-6",
};

/**
 * Star rating component — supports both display (read-only) and interactive
 * (picker) modes.
 *
 * In interactive mode: hover fills stars up to the hovered one; clicking
 * commits the value via onChange. On mouse leave, the displayed fill
 * reverts to the committed value.
 */
export function StarRating({
  value,
  max = 5,
  interactive = false,
  onChange,
  size = "md",
  disabled = false,
  className,
}: StarRatingProps) {
  const [hover, setHover] = useState(0);

  const displayValue = hover || value;
  const stars = Array.from({ length: max }, (_, i) => i + 1);

  return (
    <div
      className={cn("inline-flex items-center gap-0.5", className)}
      onMouseLeave={() => interactive && setHover(0)}
    >
      {stars.map((star) => {
        const filled = star <= displayValue;
        return (
          <button
            key={star}
            type="button"
            disabled={disabled || !interactive}
            aria-label={`${star} star${star > 1 ? "s" : ""}`}
            onClick={() => interactive && onChange?.(star)}
            onMouseEnter={() => interactive && !disabled && setHover(star)}
            className={cn(
              "transition-colors",
              interactive && !disabled
                ? "cursor-pointer hover:scale-110 transition-transform"
                : "cursor-default",
              filled
                ? "text-orange-500"
                : "text-zinc-300 dark:text-zinc-700"
            )}
          >
            <Star
              className={cn(SIZE_MAP[size], filled && "fill-current")}
            />
          </button>
        );
      })}
    </div>
  );
}
