"use client";

import { useState, useRef, useCallback, useEffect } from "react";
import {
  Bold,
  Italic,
  Underline,
  AlignLeft,
  AlignCenter,
  AlignRight,
  ChevronUp,
  ChevronDown,
  Plus,
  Loader2,
  ImageIcon,
  Upload,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { EditableBlock as EditableBlockType, ParagraphType } from "@/types/api";

interface ParagraphBlockProps {
  block: EditableBlockType;
  index: number;
  totalBlocks: number;
  onContentChange: (id: string, content: string) => void;
  onTypeChange: (id: string, type: ParagraphType) => void;
  onMoveUp: (index: number) => void;
  onMoveDown: (index: number) => void;
  onEnterAtEnd: (index: number) => void;
  onImageUpload: (index: number, file: File) => void;
  imageUploading: boolean;
  blockKey: string;
}

const TYPE_LABELS: Record<ParagraphType, string> = {
  narration: "Narration",
  dialogue: "Dialogue",
  action: "Action",
  scene_break: "Scene Break",
  note: "Note",
  image: "Image",
};

// ─── Floating Mini Text Editor ──────────────────────────────────────────

function MiniTextEditor({
  target,
  onFormat,
}: {
  target: HTMLTextAreaElement | null;
  onFormat: (cmd: string, value?: string) => void;
}) {
  const [textColor, setTextColor] = useState("#000000");

  const exec = useCallback(
    (cmd: string, value?: string) => {
      onFormat(cmd, value);
    },
    [onFormat]
  );

  if (!target) return null;

  return (
    <div
      className="absolute -top-10 left-1/2 -translate-x-1/2 z-50 flex items-center gap-0.5 rounded-lg bg-zinc-900 dark:bg-zinc-800 px-1.5 py-1 shadow-xl ring-1 ring-zinc-700"
      style={{ pointerEvents: "auto" }}
    >
      {/* Bold */}
      <button
        type="button"
        onMouseDown={(e) => { e.preventDefault(); exec("bold"); }}
        className="flex items-center justify-center w-7 h-7 rounded text-zinc-300 hover:text-white hover:bg-zinc-700 transition-colors"
        title="Bold"
      >
        <Bold className="h-3.5 w-3.5" />
      </button>
      {/* Italic */}
      <button
        type="button"
        onMouseDown={(e) => { e.preventDefault(); exec("italic"); }}
        className="flex items-center justify-center w-7 h-7 rounded text-zinc-300 hover:text-white hover:bg-zinc-700 transition-colors"
        title="Italic"
      >
        <Italic className="h-3.5 w-3.5" />
      </button>
      {/* Underline */}
      <button
        type="button"
        onMouseDown={(e) => { e.preventDefault(); exec("underline"); }}
        className="flex items-center justify-center w-7 h-7 rounded text-zinc-300 hover:text-white hover:bg-zinc-700 transition-colors"
        title="Underline"
      >
        <Underline className="h-3.5 w-3.5" />
      </button>

      {/* Separator */}
      <span className="w-px h-5 bg-zinc-700 mx-0.5" />

      {/* Align left */}
      <button
        type="button"
        onMouseDown={(e) => { e.preventDefault(); exec("align", "left"); }}
        className="flex items-center justify-center w-7 h-7 rounded text-zinc-300 hover:text-white hover:bg-zinc-700 transition-colors"
        title="Align left"
      >
        <AlignLeft className="h-3.5 w-3.5" />
      </button>
      {/* Align center */}
      <button
        type="button"
        onMouseDown={(e) => { e.preventDefault(); exec("align", "center"); }}
        className="flex items-center justify-center w-7 h-7 rounded text-zinc-300 hover:text-white hover:bg-zinc-700 transition-colors"
        title="Align center"
      >
        <AlignCenter className="h-3.5 w-3.5" />
      </button>
      {/* Align right */}
      <button
        type="button"
        onMouseDown={(e) => { e.preventDefault(); exec("align", "right"); }}
        className="flex items-center justify-center w-7 h-7 rounded text-zinc-300 hover:text-white hover:bg-zinc-700 transition-colors"
        title="Align right"
      >
        <AlignRight className="h-3.5 w-3.5" />
      </button>

      {/* Separator */}
      <span className="w-px h-5 bg-zinc-700 mx-0.5" />

      {/* Text color */}
      <label
        className="flex items-center gap-1 cursor-pointer w-7 h-7 rounded hover:bg-zinc-700 transition-colors justify-center"
        title="Text color"
      >
        <span className="text-zinc-300 text-xs font-semibold">A</span>
        <input
          type="color"
          value={textColor}
          onChange={(e) => {
            setTextColor(e.target.value);
            exec("color", e.target.value);
          }}
          className="absolute opacity-0 w-7 h-7 cursor-pointer"
        />
        <span
          className="absolute bottom-1 left-1/2 -translate-x-1/2 w-3 h-0.5 rounded-full"
          style={{ backgroundColor: textColor }}
        />
      </label>
    </div>
  );
}

// ─── Paragraph Block ────────────────────────────────────────────────────

export function ParagraphBlock({
  block,
  index,
  totalBlocks,
  onContentChange,
  onTypeChange,
  onMoveUp,
  onMoveDown,
  onEnterAtEnd,
  onImageUpload,
  imageUploading,
  blockKey,
}: ParagraphBlockProps) {
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isFocused, setIsFocused] = useState(false);

  // ── Enter handler: create new block at end, focus it ──
  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
      if (e.key === "Enter" && !e.shiftKey) {
        const textarea = e.currentTarget;
        const cursorPos = textarea.selectionStart;
        const textLength = textarea.value.length;
        if (cursorPos === textLength) {
          e.preventDefault();
          onEnterAtEnd(index);
        }
      }
    },
    [index, onEnterAtEnd]
  );

  // ── Focus next block after Enter creates a new one ──
  useEffect(() => {
    // If this is a newly added block (empty content + focused), auto-focus.
    if (block.isNew && block.content === "" && textareaRef.current) {
      textareaRef.current.focus();
    }
  }, [block.isNew, block.content]);

  const handleFileSelect = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (file) onImageUpload(index, file);
      e.target.value = "";
    },
    [index, onImageUpload]
  );

  // ── Format handler: wraps selected text with HTML tags ──
  const handleFormat = useCallback(
    (cmd: string, value?: string) => {
      const textarea = textareaRef.current;
      if (!textarea) return;
      const start = textarea.selectionStart;
      const end = textarea.selectionEnd;
      const selectedText = textarea.value.substring(start, end);
      if (!selectedText) return;

      let wrapped = selectedText;
      switch (cmd) {
        case "bold":
          wrapped = `<strong>${selectedText}</strong>`;
          break;
        case "italic":
          wrapped = `<em>${selectedText}</em>`;
          break;
        case "underline":
          wrapped = `<u>${selectedText}</u>`;
          break;
        case "color":
          wrapped = `<span style="color:${value}">${selectedText}</span>`;
          break;
        case "align":
          wrapped = `<div style="text-align:${value}">${selectedText}</div>`;
          break;
      }

      const newContent =
        textarea.value.substring(0, start) + wrapped + textarea.value.substring(end);
      onContentChange(blockKey, newContent);

      // Restore cursor position after re-render
      requestAnimationFrame(() => {
        textarea.focus();
        textarea.setSelectionRange(start + wrapped.length, start + wrapped.length);
      });
    },
    [blockKey, onContentChange]
  );

  const isImage = block.type === "image";

  return (
    <div className="flex items-start gap-2 group relative">
      {/* Left controls: type dropdown + order */}
      <div className="flex flex-col items-center gap-1 shrink-0 w-20 pt-1">
        <Select
          value={block.type}
          onValueChange={(v) => onTypeChange(blockKey, v as ParagraphType)}
        >
          <SelectTrigger className="h-7 text-[11px] px-1.5 w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {(Object.keys(TYPE_LABELS) as ParagraphType[]).map((t) => (
              <SelectItem key={t} value={t} className="text-xs">
                {TYPE_LABELS[t]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <span className="text-[10px] text-zinc-300 dark:text-zinc-600 tabular-nums">
          #{block.order}
        </span>
      </div>

      {/* Content area */}
      <div className="flex-1 min-w-0 relative">
        {/* Floating mini editor — only on focused text blocks */}
        {isFocused && !isImage && (
          <MiniTextEditor
            target={textareaRef.current}
            onFormat={handleFormat}
          />
        )}

        {isImage ? (
          <div className="flex flex-col gap-2">
            {block.content ? (
              <div className="relative rounded-lg overflow-hidden border border-zinc-200 dark:border-zinc-800 max-w-md">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={block.content} alt="Paragraph image" className="w-full h-auto" />
                <Button
                  size="sm"
                  variant="outline"
                  className="absolute top-2 right-2 h-7 text-xs"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={imageUploading}
                >
                  {imageUploading ? <Loader2 className="h-3 w-3 animate-spin" /> : <Upload className="h-3 w-3" />}
                  Replace
                </Button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={imageUploading}
                className="flex flex-col items-center justify-center gap-2 w-full py-8 rounded-lg border border-dashed border-zinc-300 dark:border-zinc-700 text-zinc-400 hover:text-orange-500 hover:border-orange-300 transition-colors"
              >
                {imageUploading ? <Loader2 className="h-6 w-6 animate-spin" /> : <ImageIcon className="h-6 w-6" />}
                <span className="text-xs">Upload image</span>
              </button>
            )}
            <input ref={fileInputRef} type="file" accept="image/*" onChange={handleFileSelect} className="hidden" aria-hidden />
          </div>
        ) : (
          /* Textarea — borderless, underline only, larger */
          <textarea
            ref={textareaRef}
            value={block.content}
            onChange={(e) => onContentChange(blockKey, e.target.value)}
            onKeyDown={handleKeyDown}
            onFocus={() => setIsFocused(true)}
            onBlur={() => setIsFocused(false)}
            rows={block.type === "scene_break" ? 1 : 4}
            placeholder={`Write ${block.type}...`}
            className="font-paragraph w-full resize-none text-base leading-[1.8] bg-transparent outline-none border-0 border-b border-transparent focus:border-zinc-300 dark:focus:border-zinc-600 transition-colors py-2 px-1 text-zinc-800 dark:text-zinc-200 placeholder:text-zinc-300 dark:placeholder:text-zinc-600"
          />
        )}
      </div>

      {/* Right controls: move up/down */}
      <div className="flex flex-col gap-0.5 shrink-0 pt-1 opacity-0 group-hover:opacity-100 transition-opacity">
        <Button
          size="icon"
          variant="ghost"
          className="h-6 w-6 text-zinc-300 hover:text-zinc-700 dark:hover:text-zinc-200"
          onClick={() => onMoveUp(index)}
          disabled={index === 0}
          title="Move up"
        >
          <ChevronUp className="h-3.5 w-3.5" />
        </Button>
        <Button
          size="icon"
          variant="ghost"
          className="h-6 w-6 text-zinc-300 hover:text-zinc-700 dark:hover:text-zinc-200"
          onClick={() => onMoveDown(index)}
          disabled={index === totalBlocks - 1}
          title="Move down"
        >
          <ChevronDown className="h-3.5 w-3.5" />
        </Button>
      </div>
    </div>
  );
}
