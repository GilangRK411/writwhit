/**
 * Chapter edit persistence — localStorage-backed draft autosave.
 */
import type { EditableBlock } from "@/types/api";

export type ChapterEditMode = "chapter" | "content";

export interface ChapterEditDraft {
  mode: ChapterEditMode;
  editTitle?: string;
  editSummary?: string;
  contentTitle?: string;
  contentSummary?: string;
  contentBlocks?: EditableBlock[];
  savedAt: number;
}

/** Build the localStorage key for a given chapter. */
export function chapterEditKey(chapterId: string): string {
  return `chapter-edit-${chapterId}`;
}

/** Read the draft for a chapter. Returns null if missing/malformed. */
export function readChapterEditDraft(chapterId: string): ChapterEditDraft | null {
  if (!chapterId) return null;
  try {
    const raw = localStorage.getItem(chapterEditKey(chapterId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as ChapterEditDraft;
    if (!parsed || typeof parsed !== "object") return null;
    if (parsed.mode !== "chapter" && parsed.mode !== "content") return null;
    return parsed;
  } catch {
    return null;
  }
}

/** Write (replace) the draft for a chapter. Silently ignores write failures. */
export function writeChapterEditDraft(
  chapterId: string,
  draft: ChapterEditDraft
): void {
  if (!chapterId) return;
  try {
    localStorage.setItem(
      chapterEditKey(chapterId),
      JSON.stringify({ ...draft, savedAt: Date.now() })
    );
  } catch {
  }
}

/** Patch the draft (merge with existing, or create if absent). */
export function patchChapterEditDraft(
  chapterId: string,
  patch: Partial<Omit<ChapterEditDraft, "savedAt">>
): void {
  if (!chapterId) return;
  const existing = readChapterEditDraft(chapterId);
  const next: ChapterEditDraft = {
    mode: patch.mode ?? existing?.mode ?? "chapter",
    editTitle: patch.editTitle ?? existing?.editTitle,
    editSummary: patch.editSummary ?? existing?.editSummary,
    contentTitle: patch.contentTitle ?? existing?.contentTitle,
    contentSummary: patch.contentSummary ?? existing?.contentSummary,
    contentBlocks: patch.contentBlocks ?? existing?.contentBlocks,
    savedAt: Date.now(),
  };
  writeChapterEditDraft(chapterId, next);
}

/** Remove the draft for a chapter (called on Save success or Cancel). */
export function clearChapterEditDraft(chapterId: string): void {
  if (!chapterId) return;
  try {
    localStorage.removeItem(chapterEditKey(chapterId));
  } catch {
  }
}
