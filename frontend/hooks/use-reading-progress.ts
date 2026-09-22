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
const VIEW_RATIO_THRESHOLD = 0.5;
const SCROLL_WRITE_THROTTLE_MS = 500;

export function useReadingProgress({
  chapterId,
  paragraphs,
  enabled,
}: UseReadingProgressOptions): UseReadingProgressReturn {
  const [progress, setProgress] = useState(0);
  const [viewedCount, setViewedCount] = useState(0);

  // ── In-memory refs (synced with localStorage) ──
  const viewedRef = useRef<Set<string>>(new Set());
  const lastReportedRef = useRef<number>(0);
  const currentProgressRef = useRef<number>(0);
  const observerRef = useRef<IntersectionObserver | null>(null);
  const isPostingRef = useRef<boolean>(false);
  const chapterIdRef = useRef<string>(chapterId);
  const enabledRef = useRef<boolean>(enabled);
  const restoredRef = useRef<boolean>(false);
  const lastScrollWriteRef = useRef<number>(0);

  chapterIdRef.current = chapterId;
  enabledRef.current = enabled;

  const totalCount = paragraphs.length;

  // ── POST helper ──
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
          await updateChapterProgress(chapterIdRef.current, current, {
            keepalive,
          });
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

  // ── Main effect: restore from localStorage + set up observer ──
  useEffect(() => {
    if (!enabled) return;
    if (!chapterId) return;
    if (totalCount === 0) return;

    // ── Step 1: Restore from localStorage ──
    const stored = readReadingProgress(chapterId);

    viewedRef.current = new Set();

    if (stored && stored.progress > 0) {
      currentProgressRef.current = stored.progress;
      lastReportedRef.current = stored.progress;
      setProgress(stored.progress);
      const restoredViewed = Math.round(
        (stored.progress / 100) * totalCount
      );
      setViewedCount(restoredViewed);

      viewedRef.current = new Set(
        paragraphs.slice(0, restoredViewed).map((p) => p.id)
      );

      requestAnimationFrame(() => {
        const maxScroll =
          document.documentElement.scrollHeight - window.innerHeight;
        const targetY = Math.max(0, Math.min(stored.scrollY, maxScroll));
        if (targetY > 0) {
          window.scrollTo({ top: targetY, behavior: "auto" });
        }
      });
    } else {
      currentProgressRef.current = 0;
      lastReportedRef.current = 0;
      setProgress(0);
      setViewedCount(0);
    }

    restoredRef.current = true;

    // ── Step 2: If already at 100%, don't set up observer ──
    if (currentProgressRef.current >= 100) {
      return;
    }

    // ── Step 3: Set up IntersectionObserver ──
    const setupObserver = () => {
      const blocks = document.querySelectorAll<HTMLElement>(".paragraph-block");
      if (blocks.length === 0) return;

      const observer = new IntersectionObserver(
        (entries) => {
          let added = false;
          for (const entry of entries) {
            if (
              entry.isIntersecting &&
              entry.intersectionRatio >= VIEW_RATIO_THRESHOLD
            ) {
              const id = entry.target.getAttribute("data-paragraph-id");
              if (id && !viewedRef.current.has(id)) {
                viewedRef.current.add(id);
                added = true;
              }
            }
          }
          if (!added) return;

          const viewed = viewedRef.current.size;
          const pct = Math.min(
            100,
            Math.round((viewed / totalCount) * 100)
          );
          currentProgressRef.current = pct;
          setProgress(pct);
          setViewedCount(viewed);

          writeReadingProgress(chapterIdRef.current, {
            progress: pct,
            time: Date.now(),
          });

          void postProgress(false, false);

          if (pct >= 100) {
            observerRef.current?.disconnect();
            observerRef.current = null;
          }
        },
        {
          threshold: [VIEW_RATIO_THRESHOLD],
          root: null,
          rootMargin: "0px",
        }
      );

      blocks.forEach((el) => observer.observe(el));
      observerRef.current = observer;
    };

    const rafId = requestAnimationFrame(setupObserver);

    // ── Step 4: Scroll listener for scrollY persistence ──
    const handleScroll = () => {
      const now = Date.now();
      if (now - lastScrollWriteRef.current < SCROLL_WRITE_THROTTLE_MS) return;
      lastScrollWriteRef.current = now;
      writeReadingProgress(chapterIdRef.current, {
        scrollY: window.scrollY,
        time: now,
      });
    };

    // ── Step 5: Exit handlers (visibilitychange + beforeunload) ──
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

    window.addEventListener("scroll", handleScroll, { passive: true });
    document.addEventListener("visibilitychange", handleVisibilityChange);
    window.addEventListener("beforeunload", handleBeforeUnload);

    return () => {
      cancelAnimationFrame(rafId);
      observerRef.current?.disconnect();
      observerRef.current = null;
      window.removeEventListener("scroll", handleScroll);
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

      restoredRef.current = false;
    };
  }, [chapterId, enabled, totalCount]);

  return { progress, viewedCount, totalCount };
}
