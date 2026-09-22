"use client";

import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";

// ── ChapterProgressBar ────────────────────────────────────────────────────
export interface ChapterProgressBarProps {
  progress: number;
  stickyTopClass: string;
}

const HIDE_DELAY_MS = 2000;

export function ChapterProgressBar({
  progress,
  stickyTopClass,
}: ChapterProgressBarProps) {
  const [showPercent, setShowPercent] = useState(false);
  const hideTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const rafScheduledRef = useRef(false);

  // ── Scroll-activity-based show/hide of the percentage badge ──
  useEffect(() => {
    function onScroll() {
      if (rafScheduledRef.current) return;
      rafScheduledRef.current = true;
      requestAnimationFrame(() => {
        rafScheduledRef.current = false;
        setShowPercent(true);
        if (hideTimeoutRef.current) clearTimeout(hideTimeoutRef.current);
        hideTimeoutRef.current = setTimeout(() => {
          setShowPercent(false);
        }, HIDE_DELAY_MS);
      });
    }

    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      if (hideTimeoutRef.current) clearTimeout(hideTimeoutRef.current);
    };
  }, []);

  const clamped = Math.max(0, Math.min(100, Math.round(progress)));

  return (
    <div
      className={cn(
        "sticky z-30 h-1 w-full bg-zinc-200 dark:bg-zinc-800",
        stickyTopClass
      )}
      role="progressbar"
      aria-valuenow={clamped}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-label="Reading progress"
    >
      {/* Fill — smooth width transition so it animates between updates */}
      <div
        className="h-full bg-blue-500 transition-[width] duration-200 ease-out"
        style={{ width: `${clamped}%` }}
      />

      {/* Percentage badge — fades in/out based on scroll activity */}
      <div
        className={cn(
          "absolute right-3 -bottom-7 px-2 py-0.5 rounded-md bg-blue-500 text-white text-xs font-semibold tabular-nums shadow-md pointer-events-none",
          "transition-opacity duration-200",
          showPercent && clamped > 0
            ? "opacity-100"
            : "opacity-0"
        )}
      >
        {clamped}%
      </div>
    </div>
  );
}
