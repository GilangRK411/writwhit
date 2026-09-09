"use client";

import { useState, useCallback, useMemo, useRef, useEffect } from "react";
import { Check, X, Plus, AlertCircle, Upload, Trash2, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { ParagraphBlock } from "@/components/chapter/paragraph-block";
import {
  getParagraph,
  getChapterParagraphs,
  createParagraph,
  updateParagraph,
  deleteParagraph,
} from "@/lib/api/chapter";
import { updateChapter } from "@/lib/api/chapter";
import { useQueryClient } from "@tanstack/react-query";
import { useAutosave } from "@/hooks/use-autosave";
import type {
  EditableBlock,
  ParagraphResponse,
  ParagraphType,
  ChapterResponse,
  ChapterCheckpointResponse,
} from "@/types/api";
import { ApiError } from "@/types/api";
import {
  readChapterEditDraft,
  patchChapterEditDraft,
  clearChapterEditDraft,
  fileToDataUrl,
  dataUrlToFile,
} from "@/lib/chapter-edit-storage";

interface ParagraphEditorProps {
  chapter: ChapterResponse;
  paragraphs: ParagraphResponse[];
  onSave: (data: {
    title: string;
    summary: string;
    blocks: EditableBlock[];
  }) => Promise<void>;
  onCancel: () => void;
  saving: boolean;
  onImageUpload: (
    chapterId: string,
    file: File,
    order: number,
    existingParagraphId?: string
  ) => Promise<string>;
  onCoverUpload?: (file: File) => Promise<void>;
  onCoverDeleteFile?: () => Promise<void>;
  onDeleteParagraph?: (paragraphId: string) => Promise<void>;
  onDirtyChange?: (dirty: boolean) => void;
  onSaveReady?: (handler: () => void) => void;
  onCancelReady?: (cancel: () => void) => void;
  onWordCountChange?: (count: number) => void;
  onRevertAllReady?: (handler: () => Promise<void>) => void;
  onRevertingAllChange?: (reverting: boolean) => void;
  onRestoreReady?: (handler: (cp: ChapterCheckpointResponse) => Promise<void>) => void;
}

function toEditableBlocks(paragraphs: ParagraphResponse[]): EditableBlock[] {
  return paragraphs
    .slice()
    .sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
    .map((p) => ({
      id: p.id,
      type: (p.type as ParagraphType) || "narration",
      content: p.content ?? "",
      order: p.order ?? 0,
      isDirty: false,
      isNew: false,
      isDeleted: false,
    }));
}

export function ParagraphEditor({
  chapter,
  paragraphs,
  onSave,
  onCancel,
  saving,
  onImageUpload,
  onCoverUpload,
  onCoverDeleteFile,
  onDeleteParagraph,
  onDirtyChange,
  onSaveReady,
  onCancelReady,
  onWordCountChange,
  onRevertAllReady,
  onRevertingAllChange,
  onRestoreReady,
}: ParagraphEditorProps) {
  const draft = useMemo(
    () => readChapterEditDraft(chapter.id),
    [chapter.id]
  );
  const restored = Boolean(draft?.contentBlocks && draft.contentBlocks.length > 0);

  const [title, setTitle] = useState(
    restored && draft?.contentTitle != null
      ? draft.contentTitle
      : chapter.title ?? ""
  );
  const [summary, setSummary] = useState(
    restored && draft?.contentSummary != null
      ? draft.contentSummary
      : chapter.summary ?? ""
  );
  const [blocks, setBlocks] = useState<EditableBlock[]>(() => {
    if (restored && draft?.contentBlocks) {
      return draft.contentBlocks;
    }
    return toEditableBlocks(paragraphs);
  });
  const [imageUploading, setImageUploading] = useState(false);
  const coverFileRef = useRef<HTMLInputElement>(null);
  const newBlockFocusRef = useRef<number | null>(null);

  // ── Publish progress tracking ──
  const [publishing, setPublishing] = useState(false);

  // ── Revert tracking ──
  const [revertSignals, setRevertSignals] = useState<Record<string, number>>({});
  const [revertingKey, setRevertingKey] = useState<string | null>(null);
  const [revertingAll, setRevertingAll] = useState(false);

  // ── Deferred cover operations ──
  const [localCoverUrl, setLocalCoverUrl] = useState<string | null>(null);
  const pendingCoverFile = useRef<File | null>(null);
  const [coverDeleteMarked, setCoverDeleteMarked] = useState(false);
  const coverUrl = coverDeleteMarked ? null : (localCoverUrl ?? chapter.cover_url);

  // ── Live word count ──
  const liveWordCount = useMemo(() => {
    return blocks.reduce((sum, b) => {
      if (b.isDeleted) return sum;
      if (b.type === "image") return sum;
      const text = b.content
        .replace(/<[^>]+>/g, " ")
        .replace(/&nbsp;/g, " ")
        .replace(/&[a-z]+;/gi, " ")
        .trim();
      if (!text) return sum;
      const words = text.split(/\s+/).filter(Boolean);
      return sum + words.length;
    }, 0);
  }, [blocks]);

  useEffect(() => {
    onWordCountChange?.(liveWordCount);
  }, [liveWordCount, onWordCountChange]);

  // ── Autosave: debounce writes to localStorage.
  const autosaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const cancelledRef = useRef(false);
  useEffect(() => {
    if (autosaveTimerRef.current) {
      clearTimeout(autosaveTimerRef.current);
    }
    autosaveTimerRef.current = setTimeout(() => {
      if (cancelledRef.current) return;
      patchChapterEditDraft(chapter.id, {
        contentTitle: title,
        contentSummary: summary,
        contentBlocks: blocks,
      });
    }, 500);
    return () => {
      if (autosaveTimerRef.current) {
        clearTimeout(autosaveTimerRef.current);
      }
    };
  }, [chapter.id, title, summary, blocks]);

  // ── Update handlers ──
  const handleContentChange = useCallback((key: string, content: string) => {
    setBlocks((prev) =>
      prev.map((b) => {
        const blockKey = b.id ?? `temp-${prev.indexOf(b) + 1}`;
        if (blockKey !== key) return b;
        return { ...b, content, isDirty: true };
      })
    );
  }, []);

  const handleTypeChange = useCallback((key: string, type: ParagraphType) => {
    setBlocks((prev) =>
      prev.map((b) => {
        const blockKey = b.id ?? `temp-${prev.indexOf(b) + 1}`;
        if (blockKey !== key) return b;
        if (type === "image" && b.type !== "image") {
          return { ...b, type, content: "", isDirty: true };
        }
        if (type !== "image" && b.type === "image") {
          return { ...b, type, content: "", isDirty: true };
        }
        return { ...b, type, isDirty: true };
      })
    );
  }, []);

  // ── Reorder ──
  const handleMoveUp = useCallback((index: number) => {
    if (index === 0) return;
    setBlocks((prev) => {
      const next = [...prev];
      [next[index - 1], next[index]] = [next[index], next[index - 1]];
      return next.map((b, i) => ({ ...b, order: i + 1, isDirty: true }));
    });
  }, []);

  const handleMoveDown = useCallback((index: number) => {
    setBlocks((prev) => {
      if (index >= prev.length - 1) return prev;
      const next = [...prev];
      [next[index], next[index + 1]] = [next[index + 1], next[index]];
      return next.map((b, i) => ({ ...b, order: i + 1, isDirty: true }));
    });
  }, []);

  // ── Add new block ──
  const addNewBlock = useCallback(
    (atIndex: number, type: ParagraphType = "narration") => {
      setBlocks((prev) => {
        const insertAt = atIndex + 1;
        const tempId = typeof crypto !== "undefined" && crypto.randomUUID
          ? crypto.randomUUID()
          : `temp-${Date.now()}-${Math.random().toString(36).slice(2)}`;
        const newBlock: EditableBlock = {
          id: tempId,
          type,
          content: "",
          order: insertAt + 1,
          isDirty: false,
          isNew: true,
          isDeleted: false,
        };
        const next = [
          ...prev.slice(0, insertAt),
          newBlock,
          ...prev.slice(insertAt),
        ];
        return next.map((b, i) => ({ ...b, order: i + 1 }));
      });
      newBlockFocusRef.current = atIndex + 1;
    },
    []
  );

  const handleEnterAtEnd = useCallback(
    (index: number) => {
      addNewBlock(index, "narration");
    },
    [addNewBlock]
  );

  const handleAddAtEnd = useCallback(() => {
    addNewBlock(blocks.length - 1, "narration");
  }, [addNewBlock, blocks.length]);

  // ── Image upload ──
  const pendingImageFiles = useRef<Map<string, File>>(new Map());
  const [restoreComplete, setRestoreComplete] = useState(false);

  const imageRestored = useRef(false);
  useEffect(() => {
    if (imageRestored.current) return;
    imageRestored.current = true;
    if (typeof window === "undefined") {
      setRestoreComplete(true);
      return;
    }
    try {
      const existing = readChapterEditDraft(chapter.id);
      const keys = existing?.pendingImageBlockKeys;
      if (!keys || keys.length === 0) {
        setRestoreComplete(true);
        return;
      }
      const blocksWithImages = existing?.contentBlocks ?? [];
      let completed = 0;
      const total = keys.length;
      keys.forEach((blockKey) => {
        const block = blocksWithImages.find((b) =>
          (b.id ?? "") === blockKey || blockKey.startsWith("temp-")
        );
        const dataUrl = block?.content;
        if (dataUrl && dataUrl.startsWith("data:")) {
          dataUrlToFile(dataUrl, `${blockKey}.png`).then((file) => {
            if (file) pendingImageFiles.current.set(blockKey, file);
            completed++;
            if (completed === total) setRestoreComplete(true);
          });
        } else {
          completed++;
          if (completed === total) setRestoreComplete(true);
        }
      });
    } catch {
      setRestoreComplete(true);
    }
  }, [chapter.id]);

  // ── Persist pending image blockKeys to localStorage ──
  useEffect(() => {
    if (typeof window === "undefined") return;
    if (!restoreComplete) return;
    try {
      const pendingKeys: string[] = [];
      pendingImageFiles.current.forEach((_, blockKey) => {
        const block = blocks.find((b, i) =>
          (b.id ?? `temp-${i + 1}`) === blockKey
        );
        if (block && block.content.startsWith("data:")) {
          pendingKeys.push(blockKey);
        }
      });
      patchChapterEditDraft(chapter.id, {
        pendingImageBlockKeys: pendingKeys,
      });
    } catch {
    }
  }, [blocks, restoreComplete, chapter.id]);

  const handleImageUpload = useCallback(
    async (index: number, file: File) => {
      const blockKey = blocks[index].id ?? `temp-${index + 1}`;
      const dataUrl = await fileToDataUrl(file);
      if (!dataUrl) {
        toast.error("Failed to read image file.");
        return;
      }
      pendingImageFiles.current.set(blockKey, file);
      handleContentChange(blockKey, dataUrl);
      handleTypeChange(blockKey, "image");
    },
    [blocks, handleContentChange, handleTypeChange]
  );

  // ── Image delete ──
  const handleImageDelete = useCallback(
    (index: number) => {
      const block = blocks[index];
      if (!block) return;
      const blockKey = block.id ?? `temp-${index + 1}`;
      pendingImageFiles.current.delete(blockKey);
      setBlocks((prev) =>
        prev.map((b, i) =>
          i === index ? { ...b, content: "", isDirty: true } : b
        )
      );
    },
    [blocks]
  );

  // ── Delete entire block ──
  const handleDeleteBlock = useCallback((index: number) => {
    const block = blocks[index];
    if (!block) return;
    const blockKey = block.id ?? `temp-${index + 1}`;
    pendingImageFiles.current.delete(blockKey);
    setBlocks((prev) =>
      prev.map((b, i) =>
        i === index ? { ...b, isDeleted: true, isDirty: true } : b
      )
    );
  }, [blocks]);

  // ── Revert block to original (backend) state ──
  const handleRevertBlock = useCallback(
    async (index: number) => {
      const block = blocks[index];
      if (!block) return;
      if (!block.id || block.isNew) {
        toast.info("Nothing to revert — this is a new paragraph.");
        return;
      }
      const blockKey = block.id;
      setRevertingKey(blockKey);
      try {
        const original = await getParagraph(block.id);
        pendingImageFiles.current.delete(blockKey);
        setBlocks((prev) =>
          prev.map((b, i) =>
            i === index
              ? {
                  ...b,
                  content: original.content ?? "",
                  type: (original.type as ParagraphType) || b.type,
                  order: original.order ?? b.order,
                  isDirty: false,
                  isNew: false,
                  isDeleted: false,
                }
              : b
          )
        );
        setRevertSignals((prev) => ({
          ...prev,
          [blockKey]: (prev[blockKey] ?? 0) + 1,
        }));
        toast.success("Paragraph reverted to original.");
      } catch (err) {
        const message =
          err instanceof ApiError
            ? err.code === 0
              ? "Server not reachable — can't fetch original paragraph."
              : err.message
            : "Failed to revert paragraph.";
        toast.error(message);
      } finally {
        setRevertingKey(null);
      }
    },
    [blocks]
  );

  // ── Revert ALL changes (fetch fresh paragraphs + clear draft) ──
  const handleRevertAll = useCallback(async () => {
    setRevertingAll(true);
    try {
      const fresh = await getChapterParagraphs(chapter.id);
      pendingImageFiles.current.clear();
      setBlocks(toEditableBlocks(fresh));
      setTitle(chapter.title ?? "");
      setSummary(chapter.summary ?? "");
      setLocalCoverUrl(null);
      setCoverDeleteMarked(false);
      pendingCoverFile.current = null;
      clearChapterEditDraft(chapter.id);
      lastPersistedTitleRef.current = chapter.title ?? "";
      lastPersistedSummaryRef.current = chapter.summary ?? "";
      toast.success("All changes reverted to the latest server version.");
    } catch (err) {
      const message =
        err instanceof ApiError
          ? err.code === 0
            ? "Server not reachable — can't fetch latest paragraphs."
            : err.message
          : "Failed to revert all changes.";
      toast.error(message);
    } finally {
      setRevertingAll(false);
    }
  }, [chapter.id, chapter.title, chapter.summary]);

  // ── Cover upload ──
  const handleCoverSelect = useCallback(
    async (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (!file) {
        e.target.value = "";
        return;
      }
      const dataUrl = await fileToDataUrl(file);
      if (!dataUrl) {
        toast.error("Failed to read cover file.");
        e.target.value = "";
        return;
      }
      pendingCoverFile.current = file;
      setCoverDeleteMarked(false);
      setLocalCoverUrl(dataUrl);
      e.target.value = "";
    },
    []
  );

  // ── Cover delete (DEFERRED — mark only, delete on Publish) ──
  const handleCoverDeleteClick = useCallback(() => {
    pendingCoverFile.current = null;
    setCoverDeleteMarked(true);
    setLocalCoverUrl(null);
  }, []);

  // ── Dirty check ──
  const lastPersistedTitleRef = useRef(chapter.title ?? "");
  const lastPersistedSummaryRef = useRef(chapter.summary ?? "");

  const titleChanged = title !== lastPersistedTitleRef.current;
  const summaryChanged = summary !== lastPersistedSummaryRef.current;
  const hasDirtyBlocks = blocks.some(
    (b) => (b.isDirty || b.isNew) && !b.isDeleted
  );
  const hasDeletedBlocks = blocks.some(
    (b) => b.isDeleted && b.id && !b.isNew
  );
  const hasDirty = titleChanged || summaryChanged || hasDirtyBlocks || hasDeletedBlocks;

  // ── Persist changes to DB ──
  const queryClient = useQueryClient();
  const isPersistingRef = useRef(false);
  const persistChanges = useCallback(async (): Promise<boolean> => {
    if (isPersistingRef.current) return false;
    if (publishing || revertingAll) return false;

    const cid = chapter.id;
    if (!cid) return false;

    isPersistingRef.current = true;
    let anyChange = false;
    const idMappings: Array<{ tempId: string; realId: string }> = [];
    const persistedContents = new Map<string, string>();

    const currentTitle = title;
    const currentSummary = summary;
    const currentBlocks = [...blocks];

    try {
      for (const block of currentBlocks) {
        if (block.isDeleted && block.id && !block.isNew) {
          try {
            await deleteParagraph(block.id);
            anyChange = true;
          } catch (err) {
            console.warn("[persist] DELETE failed:", err);
          }
        }
      }

      for (const block of currentBlocks) {
        if (block.isNew && !block.isDeleted && block.type !== "image") {
          try {
            const created = await createParagraph(cid, {
              type: block.type,
              content: block.content,
              order: block.order,
            });
            if (block.id) {
              idMappings.push({ tempId: block.id, realId: created.id });
            }
            persistedContents.set(created.id, block.content);
            anyChange = true;
          } catch (err) {
            console.warn("[persist] POST failed:", err);
          }
        }
      }

      for (const block of currentBlocks) {
        if (
          !block.isNew &&
          block.isDirty &&
          !block.isDeleted &&
          block.type !== "image" &&
          block.id
        ) {
          try {
            await updateParagraph(block.id, {
              content: block.content,
              type: block.type,
              order: block.order,
            });
            persistedContents.set(block.id, block.content);
            anyChange = true;
          } catch (err) {
            console.warn("[persist] PATCH failed:", err);
          }
        }
      }

      if (
        currentTitle !== lastPersistedTitleRef.current ||
        currentSummary !== lastPersistedSummaryRef.current
      ) {
        try {
          await updateChapter(cid, {
            title: currentTitle,
            summary: currentSummary,
          });
          lastPersistedTitleRef.current = currentTitle;
          lastPersistedSummaryRef.current = currentSummary;
          anyChange = true;
        } catch (err) {
          console.warn("[persist] chapter PATCH failed:", err);
        }
      }

      if (anyChange) {
        setBlocks((prev) =>
          prev
            .filter((b) => !(b.isDeleted && !b.isNew))
            .map((b) => {
              const mapping = idMappings.find((m) => m.tempId === b.id);
              if (mapping) {
                const persisted = persistedContents.get(mapping.realId);
                return {
                  ...b,
                  id: mapping.realId,
                  isNew: false,
                  isDirty: persisted !== b.content,
                };
              }
              if (b.id && persistedContents.has(b.id)) {
                const persisted = persistedContents.get(b.id);
                return { ...b, isDirty: persisted !== b.content };
              }
              return b;
            })
        );

        queryClient.invalidateQueries({ queryKey: ["chapter", cid] });
        queryClient.invalidateQueries({ queryKey: ["paragraphs", cid] });
      }

      return anyChange;
    } finally {
      isPersistingRef.current = false;
    }
  }, [
    blocks,
    title,
    summary,
    chapter.id,
    publishing,
    revertingAll,
    queryClient,
  ]);

  // ── hasChanges: called by autosave interval to check if persist is needed ──
  const hasChanges = useCallback(() => {
    if (publishing || revertingAll) return false;
    const tChanged = title !== lastPersistedTitleRef.current;
    const sChanged = summary !== lastPersistedSummaryRef.current;
    const dirtyBlocks = blocks.some(
      (b) => (b.isDirty || b.isNew) && !b.isDeleted
    );
    const delBlocks = blocks.some((b) => b.isDeleted && b.id && !b.isNew);
    return tChanged || sChanged || dirtyBlocks || delBlocks;
  }, [blocks, title, summary, publishing, revertingAll]);

  // ── Autosave: persist + checkpoint every 60s while dirty ──
  useAutosave({
    chapterId: chapter.id,
    persistChanges,
    isPaused: () => publishing || revertingAll,
    hasChanges,
  });

  // ── Publish ──
  const handleSave = useCallback(async () => {
    let finalBlocks = blocks.map((b, i) => ({ ...b, order: i + 1 }));

    // ── Count total operations for progress tracking ──
    const pendingImageCount = finalBlocks.filter((b, i) => {
      const blockKey = b.id ?? `temp-${i + 1}`;
      return b.type === "image" && pendingImageFiles.current.has(blockKey);
    }).length;
    const deletedBlocksToProcess = finalBlocks.filter(
      (b) => b.isDeleted && b.id && !b.isNew
    );
    const deletedCount = deletedBlocksToProcess.length;
    const coverOpCount =
      (pendingCoverFile.current && onCoverUpload ? 1 : 0) ||
      (coverDeleteMarked && onCoverDeleteFile ? 1 : 0);
    const totalOps = pendingImageCount + deletedCount + coverOpCount + 1; // +1 for onSave

    setPublishing(true);

    try {
      if (deletedBlocksToProcess.length > 0 && onDeleteParagraph) {
        await Promise.all(
          deletedBlocksToProcess.map((b) =>
            onDeleteParagraph(b.id!).catch((err) => {
              const message = err instanceof Error ? err.message : "Failed to delete paragraph.";
              toast.error(message);
              throw err;
            })
          )
        );
      }
      for (let i = 0; i < finalBlocks.length; i++) {
        const block = finalBlocks[i];
        const blockKey = block.id ?? `temp-${i + 1}`;
        const pendingFile = pendingImageFiles.current.get(blockKey);
        if (pendingFile && block.type === "image" && !block.isDeleted) {
          try {
            const imageUrl = await onImageUpload(
              chapter.id,
              pendingFile,
              block.order,
              block.isNew ? undefined : block.id
            );
            finalBlocks[i] = {
              ...block,
              content: imageUrl,
              isNew: false,
              isDirty: false,
            };
            pendingImageFiles.current.delete(blockKey);
          } catch (err) {
            const message = err instanceof Error ? err.message : "Failed to upload image.";
            toast.error(message);
            throw err;
          }
        }
      }

      if (pendingCoverFile.current && onCoverUpload) {
        try {
          await onCoverUpload(pendingCoverFile.current);
          pendingCoverFile.current = null;
        } catch (err) {
          const message = err instanceof Error ? err.message : "Failed to upload cover.";
          toast.error(message);
          throw err;
        }
      }

      else if (coverDeleteMarked && onCoverDeleteFile) {
        try {
          await onCoverDeleteFile();
          setCoverDeleteMarked(false);
        } catch (err) {
          const message = err instanceof Error ? err.message : "Failed to delete cover.";
          toast.error(message);
          throw err;
        }
      }
      pendingImageFiles.current.clear();
      await onSave({ title: title.trim(), summary: summary.trim(), blocks: finalBlocks });
    } finally {
      setPublishing(false);
    }
  }, [blocks, title, summary, onSave, chapter.id, onImageUpload, onDeleteParagraph, onCoverUpload, onCoverDeleteFile, coverDeleteMarked]);

  useEffect(() => {
    onDirtyChange?.(hasDirty);
  }, [hasDirty, onDirtyChange]);
  useEffect(() => {
    onSaveReady?.(handleSave);
  }, [handleSave, onSaveReady]);
  useEffect(() => {
    onCancelReady?.(() => {
      cancelledRef.current = true;
      if (autosaveTimerRef.current) {
        clearTimeout(autosaveTimerRef.current);
      }
      pendingImageFiles.current.clear();
    });
  }, [onCancelReady]);

  // ── Expose revert-all handler + reverting state to parent ──
  useEffect(() => {
    onRevertAllReady?.(handleRevertAll);
  }, [handleRevertAll, onRevertAllReady]);

  useEffect(() => {
    onRevertingAllChange?.(revertingAll);
  }, [revertingAll, onRevertingAllChange]);

  // ── Restore from checkpoint: reload editor using checkpoint snapshot ──
  const handleRestoreFromCheckpoint = useCallback(
    async (cp: ChapterCheckpointResponse) => {
      setRevertingAll(true);
      try {
        const restoredBlocks: EditableBlock[] = (cp.paragraphs_snapshot ?? []).map((p) => ({
          id: p.id,
          type: (p.type as ParagraphType) || "narration",
          content: p.content ?? "",
          order: p.order ?? 0,
          isDirty: false,
          isNew: false,
          isDeleted: false,
        }));
        pendingImageFiles.current.clear();
        setBlocks(restoredBlocks);
        setTitle(cp.title ?? "");
        setSummary(cp.summary ?? "");
        setLocalCoverUrl(null);
        setCoverDeleteMarked(false);
        pendingCoverFile.current = null;
        clearChapterEditDraft(chapter.id);
        lastPersistedTitleRef.current = cp.title ?? "";
        lastPersistedSummaryRef.current = cp.summary ?? "";
      } catch {
        toast.error("Failed to reload editor after restore.");
      } finally {
        setRevertingAll(false);
      }
    },
    [chapter.id]
  );

  useEffect(() => {
    onRestoreReady?.(handleRestoreFromCheckpoint);
  }, [handleRestoreFromCheckpoint, onRestoreReady]);

  // ── Auto-focus new block after render ──
  return (
    <div className="mx-auto max-w-3xl px-4 sm:px-6 lg:px-8 py-8 flex flex-col gap-6">
      {/* ── Cover image ── */}
      <div className="relative flex justify-center">
        {coverUrl ? (
          <div className="group relative rounded-xl overflow-hidden aspect-[3/1] max-h-48 w-full">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={coverUrl}
              alt="Chapter cover"
              className="w-full h-full object-cover"
            />
            {/* Dark overlay on hover for button legibility */}
            <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none" />
            {/* Centered button stack — appears on hover */}
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
              <Button
                size="sm"
                variant="outline"
                className="h-8 px-3 text-xs bg-white/90 dark:bg-zinc-900/90 backdrop-blur-sm border-white/40 dark:border-zinc-700/60 text-zinc-800 dark:text-zinc-100 hover:bg-white dark:hover:bg-zinc-800 gap-1.5 shadow-md"
                onClick={() => coverFileRef.current?.click()}
                disabled={saving}
              >
                <Upload className="h-3 w-3" />
                Replace Cover
              </Button>
              <Button
                size="sm"
                variant="outline"
                className="h-8 px-3 text-xs bg-white/90 dark:bg-zinc-900/90 backdrop-blur-sm border-rose-300/60 dark:border-rose-700/60 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/10 hover:border-rose-400 dark:hover:border-rose-600 gap-1.5 shadow-md"
                onClick={handleCoverDeleteClick}
                disabled={saving}
              >
                <Trash2 className="h-3 w-3" />
                Remove Cover
              </Button>
            </div>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => coverFileRef.current?.click()}
            disabled={saving}
            className="flex items-center justify-center gap-2 w-full h-32 rounded-xl border border-dashed border-zinc-300 dark:border-zinc-700 text-zinc-400 hover:text-orange-500 hover:border-orange-300 transition-colors"
          >
            <Upload className="h-5 w-5" />
            <span className="text-sm">Upload cover image</span>
          </button>
        )}
        <input
          ref={coverFileRef}
          type="file"
          accept="image/*"
          onChange={handleCoverSelect}
          className="hidden"
          aria-hidden
        />
      </div>

      {/* Title (editable) */}
      <input
        type="text"
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        placeholder="Chapter title"
        className="text-balance text-3xl sm:text-4xl font-bold tracking-tight text-center text-zinc-950 dark:text-zinc-50 w-full bg-transparent border-0 border-b border-zinc-200 dark:border-zinc-800 rounded-none focus:outline-none focus:border-orange-400 px-0 pt-1 pb-2 transition-colors"
      />

      {/* Summary (editable) */}
      <textarea
        value={summary}
        onChange={(e) => setSummary(e.target.value)}
        placeholder="Chapter summary (optional)"
        rows={1}
        className="text-base sm:text-lg text-zinc-600 dark:text-zinc-400 leading-relaxed text-center max-w-2xl mx-auto w-full bg-transparent border-0 border-b border-zinc-200 dark:border-zinc-800 rounded-none focus:outline-none focus:border-orange-400 px-0 pt-1 pb-2 field-sizing-content resize-none transition-colors"
      />

      {/* ── Divider ── */}
      <div className="flex items-center justify-center my-2">
        <span className="h-px w-12 bg-zinc-200 dark:bg-zinc-800" />
        <span className="mx-2 text-zinc-300 dark:text-zinc-600 text-sm">❦</span>
        <span className="h-px w-12 bg-zinc-200 dark:bg-zinc-800" />
      </div>

      {/* ── Paragraph blocks ── */}
      {blocks.filter((b) => !b.isDeleted).length === 0 ? (
        <div className="flex flex-col items-center justify-center gap-3 py-12 text-center">
          <AlertCircle className="h-8 w-8 text-orange-500" />
          <p className="text-sm font-medium text-zinc-700 dark:text-zinc-200">
            No paragraphs yet
          </p>
          <Button
            size="sm"
            className="bg-orange-500 hover:bg-orange-600 text-white"
            onClick={() => addNewBlock(-1)}
          >
            <Plus className="h-4 w-4" />
            Add first paragraph
          </Button>
        </div>
      ) : (
        <div className="flex flex-col gap-2">
          {blocks.filter((b) => !b.isDeleted).map((block) => {
            const index = blocks.indexOf(block);
            const blockKey = block.id ?? `temp-${index + 1}`;
            return (
            <ParagraphBlock
              key={`${block.type}-${block.id ?? `temp-${index + 1}`}`}
              block={block}
              index={index}
              totalBlocks={blocks.length}
              onContentChange={handleContentChange}
              onTypeChange={handleTypeChange}
              onMoveUp={handleMoveUp}
              onMoveDown={handleMoveDown}
              onEnterAtEnd={handleEnterAtEnd}
              onImageUpload={handleImageUpload}
              onImageDelete={handleImageDelete}
              onDeleteBlock={handleDeleteBlock}
              onRevertBlock={handleRevertBlock}
              revertSignal={revertSignals[blockKey] ?? 0}
              reverting={revertingKey === blockKey}
              imageUploading={imageUploading}
              blockKey={blockKey}
            />
            );
          })}
        </div>
      )}

      {/* ── Add paragraph button ── */}
      {blocks.filter((b) => !b.isDeleted).length > 0 && (
        <Button
          variant="ghost"
          size="sm"
          className="self-start text-zinc-400 hover:text-orange-600"
          onClick={handleAddAtEnd}
        >
          <Plus className="h-4 w-4" />
          Add paragraph
        </Button>
      )}

      {/* Dirty indicator (Publish/Cancel are in navbar, but show status here) */}
      {hasDirty && (
        <p className="text-xs text-amber-500 text-center">
          Unsaved changes — use Publish in the top bar
        </p>
      )}

      {/* ── Publish loading modal ── */}
      <Dialog open={publishing} onOpenChange={() => { }}>
        <DialogContent
          className="sm:max-w-xs [&>button]:hidden border-0 bg-transparent shadow-none"
          onPointerDownOutside={(e) => e.preventDefault()}
          onEscapeKeyDown={(e) => e.preventDefault()}
          onInteractOutside={(e) => e.preventDefault()}
        >
          <DialogHeader className="sr-only">
            <DialogTitle>Publishing</DialogTitle>
            <DialogDescription>Please wait…</DialogDescription>
          </DialogHeader>
          <div className="flex items-center justify-center py-8">
            <Loader2 className="h-10 w-10 animate-spin text-orange-500" />
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}