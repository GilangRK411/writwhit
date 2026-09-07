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
  pendingImageBlockKeys?: string[];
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
    pendingImageBlockKeys: patch.pendingImageBlockKeys ?? existing?.pendingImageBlockKeys,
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

function exitedKey(chapterId: string): string {
  return `chapter-exited-${chapterId}`;
}

/** Mark a chapter as explicitly exited (Cancel/Exit button clicked). */
export function markChapterExited(chapterId: string): void {
  if (!chapterId) return;
  try {
    sessionStorage.setItem(exitedKey(chapterId), "1");
  } catch {
  }
}

/** Check if the user explicitly exited Edit mode for this chapter. */
export function isChapterExited(chapterId: string): boolean {
  if (!chapterId) return false;
  try {
    return sessionStorage.getItem(exitedKey(chapterId)) === "1";
  } catch {
    return false;
  }
}

/** Clear the exited flag (called when the user manually re-enters Edit mode). */
export function unmarkChapterExited(chapterId: string): void {
  if (!chapterId) return;
  try {
    sessionStorage.removeItem(exitedKey(chapterId));
  } catch {
  }
}

/** Convert a File to a base64 data URL. Resolves to null on failure. */
export function fileToDataUrl(file: File): Promise<string | null> {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === "string" ? reader.result : null);
    reader.onerror = () => resolve(null);
    reader.readAsDataURL(file);
  });
}

/** Convert a base64 data URL back to a File. Returns null on failure. */
export async function dataUrlToFile(dataUrl: string, filename: string): Promise<File | null> {
  try {
    const res = await fetch(dataUrl);
    const blob = await res.blob();
    return new File([blob], filename, { type: blob.type });
  } catch {
    return null;
  }
}
