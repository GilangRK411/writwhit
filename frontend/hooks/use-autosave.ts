"use client";

import { useCallback, useEffect, useRef } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  createCheckpoint,
  QK_CHECKPOINT_LATEST,
} from "@/lib/api/checkpoint";

interface UseAutosaveOptions {
  chapterId: string;
  persistChanges: () => Promise<boolean>;
  isPaused: () => boolean;
  hasChanges: () => boolean;
  intervalMs?: number;
}

/** Autosave hook — persists editor changes to DB, then creates a checkpoint. */
export function useAutosave({
  chapterId,
  persistChanges,
  isPaused,
  hasChanges,
  intervalMs = 60_000,
}: UseAutosaveOptions) {
  const queryClient = useQueryClient();

  // ── updated EVERY render ──
  const persistChangesRef = useRef(persistChanges);
  persistChangesRef.current = persistChanges;

  const isPausedRef = useRef(isPaused);
  isPausedRef.current = isPaused;

  const hasChangesRef = useRef(hasChanges);
  hasChangesRef.current = hasChanges;

  const chapterIdRef = useRef(chapterId);
  chapterIdRef.current = chapterId;

  // ── Save tracking ──
  const lastSavedAtRef = useRef(0);
  const isSavingRef = useRef(false);

  const doSave = useCallback(async (): Promise<boolean> => {
    const now = Date.now();
    if (lastSavedAtRef.current > 0 && now - lastSavedAtRef.current < intervalMs) {
      return false;
    }

    if (isSavingRef.current) return false;
    isSavingRef.current = true;

    try {
      const changed = await persistChangesRef.current();
      if (!changed) {
        return false;
      }

      const cid = chapterIdRef.current;
      if (!cid) return false;

      await createCheckpoint(cid, {});
      lastSavedAtRef.current = Date.now();

      queryClient.invalidateQueries({
        queryKey: QK_CHECKPOINT_LATEST(cid),
      });

      return true;
    } catch (err) {
      console.warn("[autosave] save failed:", err);
      return false;
    } finally {
      isSavingRef.current = false;
    }
  }, [intervalMs, queryClient]);

  useEffect(() => {
    const timer = setInterval(() => {
      if (isPausedRef.current()) return;
      if (!hasChangesRef.current()) return;
      if (!chapterIdRef.current) return;

      doSave();
    }, intervalMs);

    return () => clearInterval(timer);
  }, [intervalMs, doSave]);
}
