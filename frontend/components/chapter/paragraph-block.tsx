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
  X,
  Trash2,
  Undo2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  CustomColorPicker,
  SavedSlots,
  DEFAULT_SAVED_COLORS,
  NUM_SAVED_SLOTS,
} from "@/components/chapter/custom-color-picker";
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
  onImageDelete: (index: number) => void;
  onDeleteBlock?: (index: number) => void;
  onRevertBlock?: (index: number) => void;
  revertSignal?: number;
  reverting?: boolean;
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

// ─── Alignment normalization ─────────────────────────────────────────────
function normalizeAlignmentHtml(html: string, fallbackAlign: string | null): string {
  if (typeof document === "undefined") return html;

  const container = document.createElement("div");
  container.innerHTML = html;

  let textAlign: string | null = null;

  for (const block of Array.from(container.querySelectorAll("div, p"))) {
    const style = block.getAttribute("style") || "";
    const styleMatch = style.match(/text-align\s*:\s*(left|center|right|justify)/i);
    if (styleMatch) {
      textAlign = styleMatch[1].toLowerCase();
      break;
    }
    const alignAttr = block.getAttribute("align");
    if (alignAttr) {
      textAlign = alignAttr.toLowerCase();
      break;
    }
  }

  if (!textAlign) textAlign = fallbackAlign;
  if (!textAlign) return html;

  for (const block of Array.from(container.querySelectorAll("div, p"))) {
    const parent = block.parentNode;
    if (!parent) continue;
    while (block.firstChild) {
      parent.insertBefore(block.firstChild, block);
    }
    parent.removeChild(block);
  }

  // ── Clean up <br> artifacts on empty content ──
  if (!(container.textContent ?? "").trim()) {
    container.querySelectorAll("br").forEach((br) => br.remove());
  }

  // ── Wrap all content in a single <div> with the detected alignment ──
  const wrapper = document.createElement("div");
  wrapper.setAttribute("style", `text-align: ${textAlign}`);
  while (container.firstChild) {
    wrapper.appendChild(container.firstChild);
  }
  container.appendChild(wrapper);

  return container.innerHTML;
}

// ─── Text Color Picker ───────────────────────────────────────────────────
const TEXT_COLOR_STORAGE_KEY = "writwhit-recent-text-colors";
const MAX_RECENT_COLORS = 8;
const SAVED_TEXT_COLOR_STORAGE_KEY = "writwhit-saved-text-colors";

const CURATED_COLORS: { name: string; value: string }[] = [
  { name: "Black", value: "#1a1a1a" },
  { name: "Gray", value: "#737373" },
  { name: "Red", value: "#dc2626" },
  { name: "Orange", value: "#ea580c" },
  { name: "Yellow", value: "#ca8a04" },
  { name: "Green", value: "#16a34a" },
  { name: "Teal", value: "#0d9488" },
  { name: "Blue", value: "#2563eb" },
  { name: "Purple", value: "#9333ea" },
  { name: "Pink", value: "#db2777" },
  { name: "Brown", value: "#92400e" },
  { name: "White", value: "#ffffff" },
];

function loadRecentColors(): string[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(TEXT_COLOR_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((c): c is string => typeof c === "string" && c.length > 0)
      .slice(0, MAX_RECENT_COLORS);
  } catch {
    return [];
  }
}

function persistRecentColor(color: string): string[] {
  if (typeof window === "undefined") return loadRecentColors();
  const current = loadRecentColors();
  const normalized = color.trim().toLowerCase();
  const next = [
    color,
    ...current.filter((c) => c.toLowerCase() !== normalized),
  ].slice(0, MAX_RECENT_COLORS);
  try {
    window.localStorage.setItem(TEXT_COLOR_STORAGE_KEY, JSON.stringify(next));
  } catch {
  }
  return next;
}

function loadSavedSlots(): string[] {
  if (typeof window === "undefined") return [...DEFAULT_SAVED_COLORS];
  try {
    const raw = window.localStorage.getItem(SAVED_TEXT_COLOR_STORAGE_KEY);
    if (!raw) return [...DEFAULT_SAVED_COLORS];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [...DEFAULT_SAVED_COLORS];
    const slots = [...DEFAULT_SAVED_COLORS];
    for (let i = 0; i < Math.min(parsed.length, NUM_SAVED_SLOTS); i++) {
      const v = parsed[i];
      if (typeof v === "string" && v.length > 0) slots[i] = v;
    }
    return slots;
  } catch {
    return [...DEFAULT_SAVED_COLORS];
  }
}

function persistSavedSlot(index: number, color: string): string[] {
  const current = loadSavedSlots();
  if (index < 0 || index >= NUM_SAVED_SLOTS) return current;
  const next = [...current];
  next[index] = color;
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(SAVED_TEXT_COLOR_STORAGE_KEY, JSON.stringify(next));
    } catch {
    }
  }
  return next;
}

function TextColorPopover({
  onApply,
}: {
  onApply: (color: string, range: Range | null) => void;
}) {
  const [open, setOpen] = useState(false);
  const [recent, setRecent] = useState<string[]>([]);
  const [saved, setSaved] = useState<string[]>(() => [...DEFAULT_SAVED_COLORS]);
  const [selectedSlot, setSelectedSlot] = useState<number | null>(null);
  const [customInput, setCustomInput] = useState("#ea580c");
  const savedRange = useRef<Range | null>(null);

  useEffect(() => {
    if (open) {
      setRecent(loadRecentColors());
      setSaved(loadSavedSlots());
    }
  }, [open]);

  const captureSelection = useCallback(() => {
    const sel =
      typeof window !== "undefined" ? window.getSelection() : null;
    if (sel && sel.rangeCount > 0) {
      savedRange.current = sel.getRangeAt(0).cloneRange();
    }
  }, []);

  const applyColor = useCallback(
    (color: string) => {
      onApply(color, savedRange.current);
      setRecent(persistRecentColor(color));
      setOpen(false);
    },
    [onApply]
  );
  const saveToSelectedSlot = useCallback((color: string) => {
    const slotIndex = selectedSlot ?? 0;
    setSaved(persistSavedSlot(slotIndex, color));
  }, [selectedSlot]);
  const handleSelectSlot = useCallback((index: number) => {
    setSelectedSlot(index);
    setCustomInput(saved[index] ?? "#ffffff");
  }, [saved]);
  const handleApplySlot = useCallback((index: number) => {
    const color = saved[index];
    if (color) applyColor(color);
  }, [saved, applyColor]);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          onMouseDown={(e) => {
            e.preventDefault();
            captureSelection();
          }}
          className="relative flex items-center justify-center w-7 h-7 rounded text-zinc-300 hover:text-white hover:bg-zinc-700 transition-colors"
          title="Text color"
          aria-label="Text color"
        >
          <span className="text-xs font-semibold">A</span>
          <span
            className="absolute bottom-1 left-1/2 -translate-x-1/2 w-3 h-0.5 rounded-full pointer-events-none"
            style={{ backgroundColor: customInput }}
          />
        </button>
      </PopoverTrigger>

      <PopoverContent
        side="bottom"
        align="center"
        sideOffset={6}
        className="w-64 p-3 rounded-lg"
        onOpenAutoFocus={(e) => e.preventDefault()}
        onCloseAutoFocus={(e) => e.preventDefault()}
      >
        <div className="flex flex-col gap-3">
          {/* ── Curated colors ── */}
          <div className="flex flex-col gap-1.5">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
              Colors
            </span>
            <div className="grid grid-cols-6 gap-1.5">
              {CURATED_COLORS.map((c) => (
                <button
                  key={c.value}
                  type="button"
                  title={c.name}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => applyColor(c.value)}
                  className="h-6 w-6 rounded-md border border-zinc-200 dark:border-zinc-700 hover:scale-110 hover:ring-2 hover:ring-zinc-400 transition-transform"
                  style={{ backgroundColor: c.value }}
                />
              ))}
            </div>
          </div>

          {/* ── Custom color picker (fully custom HSV picker) ── */}
          <div className="flex flex-col gap-1.5">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
              Custom
            </span>
            <CustomColorPicker
              color={customInput}
              onChange={(hex) => setCustomInput(hex)}
              onApply={(hex) => {
                applyColor(hex);
                saveToSelectedSlot(hex);
              }}
            />

            {/* Saved Color Slots. */}
            <SavedSlots
              slots={saved}
              selectedIndex={selectedSlot}
              onSelect={handleSelectSlot}
              onApply={handleApplySlot}
            />
          </div>

          {/* ── Recent colors ── */}
          {recent.length > 0 && (
            <div className="flex flex-col gap-1.5">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                Recent
              </span>
              <div className="grid grid-cols-8 gap-1.5">
                {recent.map((c, i) => (
                  <button
                    key={`${c}-${i}`}
                    type="button"
                    title={c}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => applyColor(c)}
                    className="h-5 w-5 rounded-md border border-zinc-200 dark:border-zinc-700 hover:scale-110 transition-transform"
                    style={{ backgroundColor: c }}
                  />
                ))}
              </div>
            </div>
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}

// ─── Floating Mini Text Editor ──────────────────────────────────────────
function MiniTextEditor({
  onFormat,
  onApplyColor,
}: {
  onFormat: (cmd: string, value?: string) => void;
  onApplyColor: (color: string, range: Range | null) => void;
}) {
  const btn = (icon: React.ReactNode, cmd: string, value: string | undefined, title: string) => (
    <button
      type="button"
      onMouseDown={(e) => { e.preventDefault(); onFormat(cmd, value); }}
      className="flex items-center justify-center w-7 h-7 rounded text-zinc-300 hover:text-white hover:bg-zinc-700 transition-colors"
      title={title}
    >
      {icon}
    </button>
  );

  return (
    <div
      className="absolute -top-10 left-1/2 -translate-x-1/2 z-50 flex items-center gap-0.5 rounded-lg bg-zinc-900 dark:bg-zinc-800 px-1.5 py-1 shadow-xl ring-1 ring-zinc-700"
      style={{ pointerEvents: "auto" }}
    >
      {btn(<Bold className="h-3.5 w-3.5" />, "bold", undefined, "Bold")}
      {btn(<Italic className="h-3.5 w-3.5" />, "italic", undefined, "Italic")}
      {btn(<Underline className="h-3.5 w-3.5" />, "underline", undefined, "Underline")}
      <span className="w-px h-5 bg-zinc-700 mx-0.5" />
      {btn(<AlignLeft className="h-3.5 w-3.5" />, "justifyLeft", undefined, "Align left")}
      {btn(<AlignCenter className="h-3.5 w-3.5" />, "justifyCenter", undefined, "Align center")}
      {btn(<AlignRight className="h-3.5 w-3.5" />, "justifyRight", undefined, "Align right")}
      <span className="w-px h-5 bg-zinc-700 mx-0.5" />
      <TextColorPopover onApply={onApplyColor} />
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
  onImageDelete,
  onDeleteBlock,
  onRevertBlock,
  revertSignal,
  reverting,
  imageUploading,
  blockKey,
}: ParagraphBlockProps) {
  const editableRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isFocused, setIsFocused] = useState(false);

  // ── Set initial HTML content on mount (and when block.id changes) ──
  useEffect(() => {
    if (editableRef.current && block.content !== editableRef.current.innerHTML) {
      editableRef.current.innerHTML = block.content || "";
    }
  }, [block.id]);

  // ── Revert sync ──
  useEffect(() => {
    if (revertSignal === undefined || revertSignal === 0) return;
    if (editableRef.current && block.type !== "image") {
      editableRef.current.innerHTML = block.content || "";
      const el = editableRef.current;
      el.style.height = "auto";
      el.style.height = `${el.scrollHeight}px`;
    }
  }, [revertSignal]);

  // ── Auto-focus new blocks ──
  useEffect(() => {
    if (block.isNew && block.content === "" && editableRef.current) {
      editableRef.current.focus();
    }
  }, [block.isNew, block.content]);

  // ── Auto-grow: adjust height on input ──
  const autoGrow = useCallback(() => {
    const el = editableRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  }, []);

  // ── Handle input: sync HTML to parent state ──
  const handleInput = useCallback(() => {
    autoGrow();
    if (editableRef.current) {
      onContentChange(blockKey, editableRef.current.innerHTML);
    }
  }, [blockKey, onContentChange, autoGrow]);

  // ── Handle keydown: Enter = new block, Shift+Enter = newline ──
  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLDivElement>) => {
      if ((e.ctrlKey || e.metaKey) && e.key === "z") {
        return;
      }

      if (e.key === "Enter" && !e.shiftKey) {
        const sel = window.getSelection();
        if (!sel) return;
        const range = sel.getRangeAt(0);
        const atEnd = range.endContainer === editableRef.current?.lastChild
          || (range.endOffset === editableRef.current?.textContent?.length
            && range.endContainer.nodeType === Node.TEXT_NODE);

        if (atEnd) {
          e.preventDefault();
          onEnterAtEnd(index);
        }
      }

      // ── Backspace on empty paragraph → delete the paragraph ──
      if (e.key === "Backspace" && onDeleteBlock) {
        const el = editableRef.current;
        if (el) {
          const isEmpty = (el.textContent ?? "").trim() === "";
          if (isEmpty) {
            e.preventDefault();
            onDeleteBlock(index);
          }
        }
      }
    },
    [index, onEnterAtEnd, onDeleteBlock]
  );

  // ── Format handler: uses document.execCommand for rich text ──
  const handleFormat = useCallback((cmd: string, value?: string) => {
    const el = editableRef.current;
    if (!el) return;
    el.focus();

    const ALIGN_CMDS: Record<string, string> = {
      justifyLeft: "left",
      justifyCenter: "center",
      justifyRight: "right",
      justifyFull: "justify",
    };
    const isAlignCmd = cmd in ALIGN_CMDS;

    if (isAlignCmd) {
      const fallbackAlign = ALIGN_CMDS[cmd]!;
      const isEmpty = (el.textContent ?? "").trim() === "";

      if (isEmpty) {
        el.innerHTML = `<div style="text-align: ${fallbackAlign}"><br></div>`;

        const targetDiv = el.firstElementChild as HTMLElement | null;
        const range = document.createRange();
        if (targetDiv) {
          range.setStart(targetDiv, 0);
          range.collapse(true);
        } else {
          range.selectNodeContents(el);
          range.collapse(false);
        }
        const sel = window.getSelection();
        if (sel) {
          sel.removeAllRanges();
          sel.addRange(range);
        }
        onContentChange(blockKey, el.innerHTML);
        return;
      }

      try {
        document.execCommand("styleWithCSS", false, "true");
      } catch {
      }
      document.execCommand(cmd, false, value);
      const normalized = normalizeAlignmentHtml(el.innerHTML, fallbackAlign);
      if (normalized !== el.innerHTML) {
        el.innerHTML = normalized;
      }

      const wrapperDiv = el.firstElementChild as HTMLElement | null;
      const range = document.createRange();
      if (wrapperDiv) {
        range.selectNodeContents(wrapperDiv);
        range.collapse(false);
      } else {
        range.selectNodeContents(el);
        range.collapse(false);
      }
      const sel = window.getSelection();
      if (sel) {
        sel.removeAllRanges();
        sel.addRange(range);
      }
      onContentChange(blockKey, el.innerHTML);
    } else {
      try {
        document.execCommand("styleWithCSS", false, "false");
      } catch {
      }
      document.execCommand(cmd, false, value);
      onContentChange(blockKey, el.innerHTML);
    }
  }, [blockKey, onContentChange]);

  // ── Apply text color: focus → restore selection → execCommand ──
  const applyTextColor = useCallback(
    (color: string, range: Range | null) => {
      const el = editableRef.current;
      if (!el) {
        document.execCommand("foreColor", false, color);
        return;
      }
      el.focus();
      const sel =
        typeof window !== "undefined" ? window.getSelection() : null;
      if (range && sel) {
        sel.removeAllRanges();
        sel.addRange(range);
      }
      try {
        document.execCommand("styleWithCSS", false, "true");
      } catch {
      }
      document.execCommand("foreColor", false, color);
      onContentChange(blockKey, el.innerHTML);
    },
    [blockKey, onContentChange]
  );

  const handleFileSelect = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (file) onImageUpload(index, file);
      e.target.value = "";
    },
    [index, onImageUpload]
  );

  const isImage = block.type === "image";

  useEffect(() => {
    autoGrow();
  }, [autoGrow]);

  return (
    <div className="flex items-start gap-2 group relative">
      {/* Left controls */}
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
        {isFocused && !isImage && (
          <MiniTextEditor
            onFormat={handleFormat}
            onApplyColor={applyTextColor}
          />
        )}

        {isImage ? (
          <div className="flex flex-col gap-2 items-center">
            {block.content ? (
              <div className="relative rounded-lg overflow-hidden border border-zinc-200 dark:border-zinc-800 w-full max-w-md mx-auto">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={block.content} alt="Paragraph image" className="w-full h-auto" />
                {/* Action buttons — top-right row: Replace (left) + X (right). */}
                <div className="absolute top-2 right-2 flex items-center gap-1.5">
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-7 text-xs"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={imageUploading}
                  >
                    {imageUploading ? <Loader2 className="h-3 w-3 animate-spin" /> : <Upload className="h-3 w-3" />}
                    Replace
                  </Button>
                  {/* Delete image button. */}
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-7 w-7 p-0 text-xs border-rose-300/60 dark:border-rose-700/60 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/10 hover:border-rose-400 dark:hover:border-rose-600"
                    onClick={() => onImageDelete(index)}
                    disabled={imageUploading}
                    title="Remove image"
                    aria-label="Remove image"
                  >
                    <X className="h-3 w-3" />
                  </Button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={imageUploading}
                className="flex flex-col items-center justify-center gap-2 w-full max-w-md py-8 rounded-lg border border-dashed border-zinc-300 dark:border-zinc-700 text-zinc-400 hover:text-orange-500 hover:border-orange-300 transition-colors"
              >
                {imageUploading ? <Loader2 className="h-6 w-6 animate-spin" /> : <ImageIcon className="h-6 w-6" />}
                <span className="text-xs">Upload image</span>
              </button>
            )}
            <input ref={fileInputRef} type="file" accept="image/*" onChange={handleFileSelect} className="hidden" aria-hidden />
          </div>
        ) : (
          /* ContentEditable div. */
          <div
            ref={editableRef}
            contentEditable
            suppressContentEditableWarning
            onInput={handleInput}
            onKeyDown={handleKeyDown}
            onFocus={() => { setIsFocused(true); autoGrow(); }}
            onBlur={() => setIsFocused(false)}
            data-placeholder={`Write ${block.type}...`}
            className="font-paragraph w-full min-h-[1.75rem] text-base leading-[1.8] bg-transparent outline-none border-0 border-b border-transparent focus:border-zinc-300 dark:focus:border-zinc-600 transition-colors py-2 px-1 text-zinc-800 dark:text-zinc-200 overflow-hidden"
            style={{ wordBreak: "break-word" }}
          />
        )}
      </div>

      {/* Right controls */}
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
        {/* ── Revert to original (backend) state ── */}
        {onRevertBlock && (
          <Button
            size="icon"
            variant="ghost"
            className="h-6 w-6 text-zinc-300 hover:text-orange-600 dark:hover:text-orange-400 hover:bg-orange-50 dark:hover:bg-orange-500/10"
            onClick={() => onRevertBlock(index)}
            disabled={block.isNew || !block.id || reverting}
            title="Revert to original"
            aria-label="Revert to original"
          >
            {reverting ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Undo2 className="h-3.5 w-3.5" />
            )}
          </Button>
        )}
        {/* ── Delete entire paragraph (image blocks only) ── */}
        {isImage && onDeleteBlock && (
          <>
            <span className="h-px w-5 bg-zinc-200 dark:bg-zinc-700 my-0.5 mx-auto" aria-hidden />
            <Button
              size="icon"
              variant="ghost"
              className="h-6 w-6 text-zinc-300 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/10"
              onClick={() => onDeleteBlock(index)}
              title="Delete paragraph"
              aria-label="Delete paragraph"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </Button>
          </>
        )}
      </div>
    </div>
  );
}