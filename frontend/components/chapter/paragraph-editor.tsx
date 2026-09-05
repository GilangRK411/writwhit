"use client";

import { useState, useCallback, useMemo, useRef, useEffect } from "react";
import { Loader2, Check, X, Plus, AlertCircle, Upload } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ParagraphBlock } from "@/components/chapter/paragraph-block";
import type {
  EditableBlock,
  ParagraphResponse,
  ParagraphType,
  ChapterResponse,
} from "@/types/api";
import { ApiError } from "@/types/api";
import {
  readChapterEditDraft,
  patchChapterEditDraft,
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
  onCoverUpload: (file: File) => void;
  coverUploading: boolean;
  onDirtyChange?: (dirty: boolean) => void;
  onSaveReady?: (handler: () => void) => void;
  onCancelReady?: (cancel: () => void) => void;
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
  coverUploading,
  onDirtyChange,
  onSaveReady,
  onCancelReady,
}: ParagraphEditorProps) {
  const draft = useMemo(
    () => readChapterEditDraft(chapter.id),
    [chapter.id]
  );
  const restored = draft?.mode === "content";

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
        mode: "content",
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
        const newBlock: EditableBlock = {
          id: undefined,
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
  const handleImageUpload = useCallback(
    async (index: number, file: File) => {
      setImageUploading(true);
      try {
        const imageUrl = await onImageUpload(
          chapter.id,
          file,
          blocks[index].order,
          blocks[index].id
        );
        const blockKey = blocks[index].id ?? `temp-${index + 1}`;
        handleContentChange(blockKey, imageUrl);
        handleTypeChange(blockKey, "image");
        toast.success("Image uploaded");
      } catch (err) {
        const message = err instanceof Error ? err.message : "Failed to upload image.";
        toast.error(message);
      } finally {
        setImageUploading(false);
      }
    },
    [chapter.id, blocks, onImageUpload, handleContentChange, handleTypeChange]
  );

  // ── Cover upload ──
  const handleCoverSelect = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (file) onCoverUpload(file);
      e.target.value = "";
    },
    [onCoverUpload]
  );

  // ── Save ──
  const handleSave = useCallback(async () => {
    const finalBlocks = blocks.map((b, i) => ({ ...b, order: i + 1 }));
    await onSave({ title: title.trim(), summary: summary.trim(), blocks: finalBlocks });
  }, [blocks, title, summary, onSave]);

  // ── Dirty check ──
  const titleChanged = title !== (chapter.title ?? "");
  const summaryChanged = summary !== (chapter.summary ?? "");
  const hasDirtyBlocks = blocks.some((b) => b.isDirty || b.isNew);
  const hasDirty = titleChanged || summaryChanged || hasDirtyBlocks;
  useEffect(() => {
    onDirtyChange?.(hasDirty);
  }, [hasDirty, onDirtyChange]);
  useEffect(() => {
    const handler = () => {
      const finalBlocks = blocks.map((b, i) => ({ ...b, order: i + 1 }));
      onSave({ title: title.trim(), summary: summary.trim(), blocks: finalBlocks });
    };
    onSaveReady?.(handler);
  }, [blocks, title, summary, onSave, onSaveReady]);
  useEffect(() => {
    onCancelReady?.(() => {
      cancelledRef.current = true;
      if (autosaveTimerRef.current) {
        clearTimeout(autosaveTimerRef.current);
      }
    });
  }, [onCancelReady]);

  // ── Auto-focus new block after render ──
  return (
    <div className="mx-auto max-w-3xl px-4 sm:px-6 lg:px-8 py-8 flex flex-col gap-6">
      {/* ── Cover image ── */}
      <div className="relative flex justify-center">
        {chapter.cover_url ? (
          <div className="relative rounded-xl overflow-hidden aspect-[3/1] max-h-48 w-full">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={chapter.cover_url}
              alt="Chapter cover"
              className="w-full h-full object-cover"
            />
            {/* Bottom-center gradient overlay for button legibility */}
            <div className="absolute inset-x-0 bottom-0 h-1/3 bg-gradient-to-t from-black/50 to-transparent pointer-events-none" />
            <Button
              size="sm"
              variant="outline"
              className="absolute bottom-3 left-1/2 -translate-x-1/2 h-8 px-3 text-xs bg-white/90 dark:bg-zinc-900/90 backdrop-blur-sm border-white/40 dark:border-zinc-700/60 text-zinc-800 dark:text-zinc-100 hover:bg-white dark:hover:bg-zinc-800 gap-1.5 shadow-md"
              onClick={() => coverFileRef.current?.click()}
              disabled={coverUploading}
            >
              {coverUploading ? <Loader2 className="h-3 w-3 animate-spin" /> : <Upload className="h-3 w-3" />}
              Replace Cover
            </Button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => coverFileRef.current?.click()}
            disabled={coverUploading}
            className="flex items-center justify-center gap-2 w-full h-32 rounded-xl border border-dashed border-zinc-300 dark:border-zinc-700 text-zinc-400 hover:text-orange-500 hover:border-orange-300 transition-colors"
          >
            {coverUploading ? <Loader2 className="h-5 w-5 animate-spin" /> : <Upload className="h-5 w-5" />}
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

      {/* Title (editable). */}
      <input
        type="text"
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        placeholder="Chapter title"
        className="text-balance text-3xl sm:text-4xl font-bold tracking-tight text-center text-zinc-950 dark:text-zinc-50 w-full bg-transparent border-0 border-b border-zinc-200 dark:border-zinc-800 rounded-none focus:outline-none focus:border-orange-400 px-0 pt-1 pb-2 transition-colors"
      />

      {/* Summary (editable). */}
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
      {blocks.length === 0 ? (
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
          {blocks.map((block, index) => (
            <ParagraphBlock
              key={block.id ?? `temp-${index + 1}`}
              block={block}
              index={index}
              totalBlocks={blocks.length}
              onContentChange={handleContentChange}
              onTypeChange={handleTypeChange}
              onMoveUp={handleMoveUp}
              onMoveDown={handleMoveDown}
              onEnterAtEnd={handleEnterAtEnd}
              onImageUpload={handleImageUpload}
              imageUploading={imageUploading}
              blockKey={block.id ?? `temp-${index + 1}`}
            />
          ))}
        </div>
      )}

      {/* ── Add paragraph button ── */}
      {blocks.length > 0 && (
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

      {/* Dirty indicator (Save/Cancel are in navbar, but show status here) */}
      {hasDirty && (
        <p className="text-xs text-amber-500 text-center">
          Unsaved changes — use Save in the top bar
        </p>
      )}
    </div>
  );
}
