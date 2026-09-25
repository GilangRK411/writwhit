"use client";

import { useEffect, useRef, useState } from "react";
import { updateChapterProgress } from "@/lib/api/chapter";
import { clearCsrfToken } from "@/lib/api/csrf";
import { refreshAccessToken } from "@/lib/api/auth";
import {
  readReadingProgress,
  writeReadingProgress,
} from "@/lib/reading-progress-storage";
import type { ParagraphResponse } from "@/types/api";
import { ApiError } from "@/types/api";

// ── useReadingProgress ────────────────────────────────────────────────────
export interface UseReadingProgressOptions {
  chapterId: string;
  paragraphs: ParagraphResponse[];
  enabled: boolean;
}

export interface UseReadingProgressReturn {
  progress: number;
  viewedCount: number;
  totalCount: number;
}

const THROTTLE_MS = 2000;
const SCROLL_WRITE_THROTTLE_MS = 500;

// ── Scroll progress computation ──
function computeScrollProgress(): number {
  const blocks = document.querySelectorAll<HTMLElement>(".paragraph-block");
  if (blocks.length === 0) return 0;

  const firstRect = blocks[0].getBoundingClientRect();
  const lastRect = blocks[blocks.length - 1].getBoundingClientRect();
  const firstBlockTop = firstRect.top + window.scrollY;
  const lastBlockBottom = lastRect.bottom + window.scrollY;
  const viewportHeight = window.innerHeight;
  const scrollStart = firstBlockTop;
  const scrollEnd = lastBlockBottom - viewportHeight;
  const scrollable = scrollEnd - scrollStart;

  if (scrollable <= 0) {
    return 100;
  }

  const scrolled = window.scrollY - scrollStart;
  return Math.min(100, Math.max(0, Math.round((scrolled / scrollable) * 100)));
}

export function useReadingProgress({
  chapterId,
  paragraphs,
  enabled,
}: UseReadingProgressOptions): UseReadingProgressReturn {
  const [progress, setProgress] = useState(0);
  const [viewedCount] = useState(0);
  const totalCount = paragraphs.length;

  // ── Refs ──
  const lastReportedRef = useRef(0);
  const currentProgressRef = useRef(0);
  const isPostingRef = useRef(false);
  const chapterIdRef = useRef(chapterId);
  const enabledRef = useRef(enabled);
  const lastScrollWriteRef = useRef(0);
  const rafScheduledRef = useRef(false);

  chapterIdRef.current = chapterId;
  enabledRef.current = enabled;

  const postProgress = async (force = false, keepalive = false) => {
    if (!enabledRef.current) return;
    if (isPostingRef.current && !force) return;

    const current = currentProgressRef.current;
    const lastReported = lastReportedRef.current;

    if (!force && current <= lastReported) return;

    const now = Date.now();
    const isComplete = current >= 100;
    const stored = readReadingProgress(chapterIdRef.current);
    const lastPostTime = stored?.time ?? 0;
    const timeOk = now - lastPostTime >= THROTTLE_MS;
    if (!force && !isComplete && !timeOk) return;

    isPostingRef.current = true;
    try {
      await updateChapterProgress(chapterIdRef.current, current, { keepalive });
      lastReportedRef.current = current;
      writeReadingProgress(chapterIdRef.current, {
        progress: current,
        time: now,
      });
    } catch (err) {
      if (err instanceof ApiError && err.code === 401) {
        try {
          await refreshAccessToken();
          await updateChapterProgress(chapterIdRef.current, current, { keepalive });
          lastReportedRef.current = current;
          writeReadingProgress(chapterIdRef.current, {
            progress: current,
            time: Date.now(),
          });
        } catch {
          enabledRef.current = false;
        }
      } else if (err instanceof ApiError && err.code === 403) {
        clearCsrfToken();
      }
    } finally {
      isPostingRef.current = false;
    }
  };

  // ── Scroll handler (rAF throttled) ──
  const onScroll = () => {
    if (rafScheduledRef.current) return;
    rafScheduledRef.current = true;
    requestAnimationFrame(() => {
      rafScheduledRef.current = false;
      if (!enabledRef.current) return;

      const pct = computeScrollProgress();
      if (pct === currentProgressRef.current) return;

      currentProgressRef.current = pct;
      setProgress(pct);

      const now = Date.now();
      if (now - lastScrollWriteRef.current >= SCROLL_WRITE_THROTTLE_MS) {
        lastScrollWriteRef.current = now;
        writeReadingProgress(chapterIdRef.current, {
          progress: pct,
          scrollY: window.scrollY,
          time: now,
        });
      }

      void postProgress(false, false);

      if (pct >= 100) {
        window.removeEventListener("scroll", onScroll);
      }
    });
  };

  // ── Main effect: restore + setup ──
  useEffect(() => {
    if (!enabled) return;
    if (!chapterId) return;
    if (totalCount === 0) return;

    // ── Restore from localStorage ──
    const stored = readReadingProgress(chapterId);
    if (stored && stored.progress > 0) {
      lastReportedRef.current = stored.progress;
      currentProgressRef.current = stored.progress;
      setProgress(stored.progress);

      requestAnimationFrame(() => {
        const maxScroll =
          document.documentElement.scrollHeight - window.innerHeight;
        const targetY = Math.max(0, Math.min(stored.scrollY, maxScroll));
        if (targetY > 0) {
          window.scrollTo({ top: targetY, behavior: "auto" });
        }

        const pct = computeScrollProgress();
        if (pct !== currentProgressRef.current) {
          currentProgressRef.current = pct;
          setProgress(pct);
        }
      });
    } else {
      currentProgressRef.current = 0;
      lastReportedRef.current = 0;
      setProgress(0);
    }

    // ── Skip observer if already at 100% ──
    if (currentProgressRef.current >= 100) return;

    // ── Attach scroll listener (rAF throttled) ──
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll, { passive: true });

    // ── Exit handlers ──
    const handleVisibilityChange = () => {
      if (document.visibilityState === "hidden") {
        writeReadingProgress(chapterIdRef.current, {
          progress: currentProgressRef.current,
          scrollY: window.scrollY,
          time: Date.now(),
        });
        void postProgress(true, true);
      }
    };

    const handleBeforeUnload = () => {
      writeReadingProgress(chapterIdRef.current, {
        progress: currentProgressRef.current,
        scrollY: window.scrollY,
        time: Date.now(),
      });
      void postProgress(true, true);
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);
    window.addEventListener("beforeunload", handleBeforeUnload);

    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      window.removeEventListener("beforeunload", handleBeforeUnload);

      if (currentProgressRef.current > 0) {
        writeReadingProgress(chapterIdRef.current, {
          progress: currentProgressRef.current,
          scrollY: window.scrollY,
          time: Date.now(),
        });
        void postProgress(true, false);
      }
    };
  }, [chapterId, enabled, totalCount]);

  return { progress, viewedCount, totalCount };
}