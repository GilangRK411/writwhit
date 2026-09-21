"use client";

import { useState, useRef, useMemo, useEffect } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import {
  Loader2,
  Upload,
  ImageIcon,
  Plus,
  Trash2,
  User,
  X,
  ShieldAlert,
  Search,
  CircleHelp,
} from "lucide-react";
import { toast } from "sonner";
import { isAllowedImageType } from "@/components/common/image-compress";
import { Navbar } from "@/components/layouts/navbar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { Popover, PopoverTrigger, PopoverContent } from "@/components/ui/popover";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { createBook, uploadBookCover } from "@/lib/api/books";
import { createCharacter, uploadCharacterPhoto } from "@/lib/api/characters";
import { listCategories, filterCategories, QK_CATEGORIES } from "@/lib/api/categories";
import { searchTags } from "@/lib/api/tags";
import { ROUTES, navigate } from "@/lib/router";
import { ApiError, type CategoryDetail, type TagSummary } from "@/types/api";
import { ImageCropDialog } from "@/components/common/image-crop-dialog";

// ─── Types ──────────────────────────────────────────────────────────────

interface PendingCharacter {
  tempId: string;
  name: string;
  role: string;
  moralAlignment: string;
  description: string;
  photo: File | null;
  photoPreview: string | null;
}

// ─── Constants (dummy options) ──────────────────────────────────────────

const TARGET_AUDIENCES = [
  { value: "kids", label: "Kids (8-12)", adultOnly: false },
  { value: "teen", label: "Teen (13-18)", adultOnly: false },
  { value: "adult", label: "Adult (18+)", adultOnly: true },
];

const LANGUAGES = [
  { value: "en", label: "English" },
  { value: "es", label: "Spanish" },
  { value: "zh", label: "Chinese" },
  { value: "hi", label: "Hindi" },
  { value: "ar", label: "Arabic" },
  { value: "pt", label: "Portuguese" },
  { value: "id", label: "Indonesian" },
  { value: "fr", label: "French" },
  { value: "ja", label: "Japanese" },
  { value: "ko", label: "Korean" },
  { value: "de", label: "German" },
  { value: "tr", label: "Turkish" },
  { value: "vi", label: "Vietnamese" },
  { value: "it", label: "Italian" },
  { value: "ru", label: "Russian" },
];

const MAX_CATEGORIES = 3;
const MIN_CATEGORIES = 1;

const CHARACTER_ROLES = [
  { value: "protagonist", label: "Protagonist" },
  { value: "antagonist", label: "Antagonist" },
  { value: "deuteragonist", label: "Deuteragonist" },
  { value: "supporting", label: "Supporting" },
  { value: "minor", label: "Minor" },
];

const MORAL_ALIGNMENTS = [
  { value: "hero", label: "Hero" },
  { value: "anti-hero", label: "Anti hero" },
  { value: "villain", label: "Villain" },
  { value: "anti-villain", label: "Anti villain" },
];

// ─── Page ───────────────────────────────────────────────────────────────

export default function CreateBookPage() {
  const coverFileRef = useRef<HTMLInputElement>(null);
  const characterPhotoRef = useRef<HTMLInputElement>(null);
  const categoryContainerRef = useRef<HTMLDivElement>(null);
  const tagContainerRef = useRef<HTMLDivElement>(null);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [coverFile, setCoverFile] = useState<File | null>(null);
  const [coverPreview, setCoverPreview] = useState<string | null>(null);
  const [targetAudience, setTargetAudience] = useState("");
  const [selectedCategories, setSelectedCategories] = useState<CategoryDetail[]>([]);
  const [categorySearch, setCategorySearch] = useState("");
  const [categoryDropdownOpen, setCategoryDropdownOpen] = useState(false);
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [existingTagNames, setExistingTagNames] = useState<Set<string>>(new Set());
  const [tagInput, setTagInput] = useState("");
  const [tagDropdownOpen, setTagDropdownOpen] = useState(false);
  const [language, setLanguage] = useState("");
  const [adultMode, setAdultMode] = useState(false);

  // ── Fetch categories from GET /categories ──
  const { data: allCategories = [], isLoading: categoriesLoading } = useQuery({
    queryKey: QK_CATEGORIES,
    queryFn: listCategories,
    staleTime: 5 * 60 * 1000,
    retry: 1,
    throwOnError: false,
  });

  const filteredCategories = useMemo(() => {
    const available = allCategories.filter(
      (c) => !selectedCategories.some((s) => s.id === c.id)
    );
    return filterCategories(available, categorySearch, 50);
  }, [allCategories, selectedCategories, categorySearch]);

  // ── Tag search via GET /tags?sort=use_count&limit=100 (client-side filter) ──
  const { data: tagSearchResults, isLoading: tagSearching } = useQuery({
    queryKey: ["tag-search", tagInput],
    queryFn: () => searchTags(tagInput, 8),
    enabled: tagInput.trim().length > 0,
    staleTime: 30 * 1000,
    retry: 1,
    throwOnError: false,
  });

  const tagResults = (tagSearchResults ?? []).filter(
    (t) => !selectedTags.some((s) => s.toLowerCase() === t.name.toLowerCase())
  );
  const tagExactMatchExists = tagSearchResults?.some(
    (t) => t.name.toLowerCase() === tagInput.trim().toLowerCase()
  );

  // ── Filter target audience options based on Adult Mode ──
  const availableAudiences = useMemo(
    () => TARGET_AUDIENCES.filter((a) => a.adultOnly === adultMode),
    [adultMode]
  );

  useEffect(() => {
    if (targetAudience && !availableAudiences.some((a) => a.value === targetAudience)) {
      setTargetAudience("");
    }
  }, [availableAudiences, targetAudience]);

  // ── Close dropdowns on outside click ──
  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (categoryContainerRef.current && !categoryContainerRef.current.contains(e.target as Node)) {
        setCategoryDropdownOpen(false);
      }
      if (tagContainerRef.current && !tagContainerRef.current.contains(e.target as Node)) {
        setTagDropdownOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  // ── Category handlers (multi-select, 1-3 max) ──
  function addCategory(cat: CategoryDetail) {
    if (createMutation.isPending) return;
    if (selectedCategories.some((c) => c.id === cat.id)) return;
    if (selectedCategories.length >= MAX_CATEGORIES) {
      toast.error(`Maximum ${MAX_CATEGORIES} categories`);
      return;
    }
    setSelectedCategories([...selectedCategories, cat]);
    setCategorySearch("");
  }

  function removeCategory(catId: string) {
    if (createMutation.isPending) return;
    setSelectedCategories(selectedCategories.filter((c) => c.id !== catId));
  }

  // ── Tag handlers (inline multi-input like TagEditor) ──
  function addTag(name: string, fromBackend = false) {
    const trimmed = name.trim();
    if (!trimmed || createMutation.isPending) return;
    if (selectedTags.some((t) => t.toLowerCase() === trimmed.toLowerCase())) return;
    setSelectedTags([...selectedTags, trimmed]);
    if (fromBackend) {
      setExistingTagNames((prev) => new Set(prev).add(trimmed.toLowerCase()));
    }
    setTagInput("");
  }

  function addTagFromSearch(tag: TagSummary) {
    addTag(tag.name, true);
    setTagDropdownOpen(false);
  }

  function removeTag(name: string) {
    if (createMutation.isPending) return;
    setSelectedTags(selectedTags.filter((t) => t !== name));
    setExistingTagNames((prev) => {
      const next = new Set(prev);
      next.delete(name.toLowerCase());
      return next;
    });
  }

  function handleTagKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Enter") {
      e.preventDefault();
      const trimmed = tagInput.trim();
      if (!trimmed) return;
      const exactMatch = tagSearchResults?.find(
        (t) => t.name.toLowerCase() === trimmed.toLowerCase()
      );
      if (exactMatch) {
        addTagFromSearch(exactMatch);
      } else {
        addTag(trimmed, false);
        setTagDropdownOpen(false);
      }
    } else if (e.key === "Backspace" && tagInput === "" && selectedTags.length > 0) {
      removeTag(selectedTags[selectedTags.length - 1]);
    }
  }

  // Characters list
  const [characters, setCharacters] = useState<PendingCharacter[]>([]);
  const [characterDialogOpen, setCharacterDialogOpen] = useState(false);
  const [editingCharacter, setEditingCharacter] = useState<PendingCharacter | null>(null);

  // Character form state (inside dialog)
  const [charName, setCharName] = useState("");
  const [charRole, setCharRole] = useState("");
  const [charMoralAlignment, setCharMoralAlignment] = useState("");
  const [charDescription, setCharDescription] = useState("");
  const [charPhoto, setCharPhoto] = useState<File | null>(null);
  const [charPhotoPreview, setCharPhotoPreview] = useState<string | null>(null);

  // ── Cover handlers ──
  function handleCoverSelect(file: File | undefined) {
    if (!file) return;
    if (!isAllowedImageType(file)) {
      toast.error("Format tidak didukung. Gunakan JPG, PNG, WebP, atau GIF.");
      return;
    }
    setCoverFile(file);
    setCoverPreview(URL.createObjectURL(file));
  }

  function handleCoverClear() {
    setCoverFile(null);
    if (coverPreview) URL.revokeObjectURL(coverPreview);
    setCoverPreview(null);
    if (coverFileRef.current) coverFileRef.current.value = "";
  }

  // ── Character photo handler (inside dialog) ──
  const [cropDialogOpen, setCropDialogOpen] = useState(false);
  const [rawPhotoFile, setRawPhotoFile] = useState<File | null>(null);

  function handleCharPhotoSelect(file: File | undefined) {
    if (!file) return;
    if (!isAllowedImageType(file)) {
      toast.error("Format tidak didukung. Gunakan JPG, PNG, WebP, atau GIF.");
      return;
    }
    setRawPhotoFile(file);
    setCropDialogOpen(true);
  }

  // Called when user confirms crop — receives WebP file + preview URL
  function handleCropComplete(result: { file: File; previewUrl: string }) {
    if (charPhotoPreview) URL.revokeObjectURL(charPhotoPreview);
    setCharPhoto(result.file);
    setCharPhotoPreview(result.previewUrl);
    setRawPhotoFile(null);
    if (characterPhotoRef.current) characterPhotoRef.current.value = "";
  }

  function handleCharPhotoClear() {
    setCharPhoto(null);
    if (charPhotoPreview) URL.revokeObjectURL(charPhotoPreview);
    setCharPhotoPreview(null);
    if (characterPhotoRef.current) characterPhotoRef.current.value = "";
  }

  // ── Character dialog open/close ──
  function openAddCharacterDialog() {
    setEditingCharacter(null);
    setCharName("");
    setCharRole("");
    setCharMoralAlignment("");
    setCharDescription("");
    setCharPhoto(null);
    setCharPhotoPreview(null);
    if (characterPhotoRef.current) characterPhotoRef.current.value = "";
    setCharacterDialogOpen(true);
  }

  function openEditCharacterDialog(char: PendingCharacter) {
    setEditingCharacter(char);
    setCharName(char.name);
    setCharRole(char.role);
    setCharMoralAlignment(char.moralAlignment);
    setCharDescription(char.description);
    setCharPhoto(char.photo);
    setCharPhotoPreview(char.photoPreview);
    if (characterPhotoRef.current) characterPhotoRef.current.value = "";
    setCharacterDialogOpen(true);
  }

  function handleSaveCharacter() {
    const name = charName.trim();
    if (!name) {
      toast.error("Character name is required");
      return;
    }

    const charData: PendingCharacter = {
      tempId: editingCharacter?.tempId ?? `temp-${Date.now()}-${Math.random().toString(36).slice(2)}`,
      name,
      role: charRole,
      moralAlignment: charMoralAlignment,
      description: charDescription.trim(),
      photo: charPhoto,
      photoPreview: charPhotoPreview,
    };

    if (editingCharacter) {
      setCharacters((prev) =>
        prev.map((c) => (c.tempId === editingCharacter.tempId ? charData : c))
      );
      toast.success("Character updated");
    } else {
      setCharacters((prev) => [...prev, charData]);
      toast.success("Character added");
    }

    setCharacterDialogOpen(false);
  }

  function handleDeleteCharacter(tempId: string) {
    const char = characters.find((c) => c.tempId === tempId);
    if (char?.photoPreview) URL.revokeObjectURL(char.photoPreview);
    setCharacters((prev) => prev.filter((c) => c.tempId !== tempId));
  }

  // ── Submit mutation ──
  const createMutation = useMutation({
    mutationFn: async () => {
      // ── Validation (required fields) ──
      if (!title.trim()) {
        throw new Error("Title is required");
      }
      if (!targetAudience) {
        throw new Error("Target Audience is required");
      }
      if (!language) {
        throw new Error("Language is required");
      }
      if (selectedCategories.length < MIN_CATEGORIES) {
        throw new Error(`At least ${MIN_CATEGORIES} category is required`);
      }

      // 1. Create the book (with categories + tags + language)
      const book = await createBook({
        title: title.trim(),
        description: description.trim() || undefined,
        is_public: true,
        language: language || undefined,
        category_slugs:
          selectedCategories.length > 0
            ? selectedCategories.map((c) => c.slug ?? c.id)
            : undefined,
        tags: selectedTags.length > 0 ? selectedTags : undefined,
      });

      // 2. Upload cover (if selected)
      if (coverFile) {
        try {
          await uploadBookCover(book.id, coverFile);
        } catch (err) {
          console.warn("[create-book] cover upload failed:", err);
          toast.warning("Book created, but cover upload failed", {
            description: "You can upload the cover later from the book page.",
          });
        }
      }

      // 3. Create characters
      for (const char of characters) {
        try {
          const character = await createCharacter(book.id, {
            name: char.name,
            description: char.description || undefined,
            role: char.role || undefined,
            moral_alignment: char.moralAlignment || undefined,
          });

          if (char.photo) {
            try {
              await uploadCharacterPhoto(character.id, char.photo);
            } catch (err) {
              console.warn("[create-book] character photo upload failed:", err);
            }
          }
        } catch (err) {
          console.warn("[create-book] character creation failed:", err);
          toast.warning(`Character "${char.name}" could not be created`, {
            description: "You can add characters later from the book page.",
          });
        }
      }

      return book;
    },
    onSuccess: (book) => {
      toast.success("Book created!", {
        description: `"${book.title}" is ready. Let's add your first chapter.`,
      });
      navigate(`${ROUTES.CREATE_BOOK_CHAPTER}?bookId=${book.id}`);
    },
    onError: (err: unknown) => {
      const message =
        err instanceof ApiError
          ? err.code === 0
            ? "Server not reachable, try again later."
            : err.message
          : err instanceof Error
            ? err.message
            : "Something went wrong. Please try again.";
      toast.error("Couldn't create book", { description: message });
    },
  });

  function handlePublish() {
    createMutation.mutate();
  }

  // ── Derived ──
  const titleCount = title.length;
  const descCount = description.length;
  const canPublish =
    title.trim().length > 0 &&
    targetAudience !== "" &&
    language !== "" &&
    selectedCategories.length >= MIN_CATEGORIES &&
    !createMutation.isPending;

  return (
    <>
      <Navbar />
      <main className="flex-1 bg-zinc-50 dark:bg-zinc-950">
        {/* ── Header bar ── */}
        <div className="sticky top-16 z-30 bg-white/90 dark:bg-zinc-950/90 backdrop-blur-md border-b border-zinc-200 dark:border-zinc-800">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 h-14 flex items-center justify-between gap-4">
            <h1 className="text-lg sm:text-xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50">
              Create New Story
            </h1>
            <div className="flex items-center gap-2">
              <Button
                variant="ghost"
                size="sm"
                className="text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100"
                onClick={() => navigate(ROUTES.HOME)}
                disabled={createMutation.isPending}
              >
                Cancel
              </Button>
              <Button
                size="sm"
                className="bg-zinc-900 hover:bg-zinc-800 dark:bg-white dark:hover:bg-zinc-200 dark:text-zinc-950 text-white gap-1.5"
                onClick={handlePublish}
                disabled={!canPublish}
              >
                {createMutation.isPending && (
                  <Loader2 className="h-4 w-4 animate-spin" />
                )}
                Publish
              </Button>
            </div>
          </div>
        </div>

        {/* ── Main content: two-column layout ── */}
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12">
          <div className="grid grid-cols-1 lg:grid-cols-[280px_1fr] gap-8">
            {/* ── Left column: Cover image upload ── */}
            <div className="flex flex-col gap-3">
              <div className="lg:sticky lg:top-32 flex flex-col gap-3">
                <Label className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 px-1">
                  Cover Image
                </Label>
                {coverPreview ? (
                  <div className="relative w-full aspect-[3/4] rounded-xl overflow-hidden border border-zinc-200 dark:border-zinc-800 group shadow-sm">
                    <img
                      src={coverPreview}
                      alt="Cover preview"
                      className="w-full h-full object-cover"
                    />
                    <div className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 transition-opacity flex flex-col items-center justify-center gap-2">
                      <button
                        type="button"
                        onClick={() => coverFileRef.current?.click()}
                        disabled={createMutation.isPending}
                        className="flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-white/90 dark:bg-zinc-900/90 text-xs font-medium text-zinc-800 dark:text-zinc-100 hover:bg-white dark:hover:bg-zinc-800 transition-colors"
                      >
                        <Upload className="h-3.5 w-3.5" />
                        Replace
                      </button>
                      <button
                        type="button"
                        onClick={handleCoverClear}
                        disabled={createMutation.isPending}
                        className="flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-rose-500/90 text-xs font-medium text-white hover:bg-rose-500 transition-colors"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Remove
                      </button>
                    </div>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => coverFileRef.current?.click()}
                    disabled={createMutation.isPending}
                    className="flex flex-col items-center justify-center gap-3 w-full aspect-[3/4] rounded-xl border-2 border-dashed border-zinc-300 dark:border-zinc-700 text-zinc-400 hover:text-orange-500 hover:border-orange-400 dark:hover:border-orange-500/50 hover:bg-orange-50/30 dark:hover:bg-orange-500/5 transition-all bg-white dark:bg-zinc-900"
                  >
                    <div className="rounded-full bg-zinc-100 dark:bg-zinc-800 p-3">
                      <ImageIcon className="h-6 w-6" />
                    </div>
                    <div className="flex flex-col items-center gap-1">
                      <span className="text-sm font-medium">Add Cover Image</span>
                      <span className="text-xs text-zinc-400 dark:text-zinc-500">Click to upload</span>
                    </div>
                  </button>
                )}
                <input
                  ref={coverFileRef}
                  type="file"
                  accept="image/*"
                  onChange={(e) => handleCoverSelect(e.target.files?.[0])}
                  className="hidden"
                  aria-hidden
                />
                <p className="text-xs text-zinc-400 dark:text-zinc-500 text-center italic">
                  Recommended size: 512×800 pixels
                </p>
              </div>
            </div>

            {/* ── Right column: Form ── */}
            <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 shadow-sm p-6 sm:p-8 flex flex-col gap-8">
              {/* ── Title ── */}
              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between">
                  <Label htmlFor="book-title" className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                    Title <span className="text-rose-500">*</span>
                  </Label>
                  <span className="text-xs text-zinc-400 dark:text-zinc-500 tabular-nums">
                    {titleCount}/100
                  </span>
                </div>
                <Input
                  id="book-title"
                  type="text"
                  placeholder="e.g. The Lantern's Glow"
                  value={title}
                  onChange={(e) => setTitle(e.target.value.slice(0, 100))}
                  disabled={createMutation.isPending}
                  autoComplete="off"
                  className="text-base"
                />
              </div>

              {/* ── Description ── */}
              <div className="flex flex-col gap-2">
                <Label htmlFor="book-description" className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                  Description
                </Label>
                <Textarea
                  id="book-description"
                  placeholder="Tell readers what your story is about..."
                  rows={4}
                  value={description}
                  onChange={(e) => setDescription(e.target.value.slice(0, 2000))}
                  disabled={createMutation.isPending}
                  className="resize-none"
                />
                <div className="flex justify-end">
                  <span className="text-xs text-zinc-400 dark:text-zinc-500 tabular-nums">
                    {descCount}/2000
                  </span>
                </div>
              </div>

              {/* ── Main Characters ── */}
              <div className="flex flex-col gap-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                    Main Characters
                  </h3>
                  <button
                    type="button"
                    onClick={openAddCharacterDialog}
                    disabled={createMutation.isPending}
                    className="flex items-center gap-1 text-xs font-semibold text-zinc-700 dark:text-zinc-300 hover:text-orange-600 dark:hover:text-orange-400 transition-colors"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Add Character
                  </button>
                </div>

                {characters.length === 0 ? (
                  <div className="rounded-lg border border-dashed border-zinc-200 dark:border-zinc-800 py-8 text-center">
                    <p className="text-sm text-zinc-400 dark:text-zinc-500">
                      No characters added yet
                    </p>
                  </div>
                ) : (
                  <div className="flex flex-col gap-2">
                    {characters.map((char) => (
                      <div
                        key={char.tempId}
                        className="flex items-center gap-3 rounded-lg border border-zinc-200 dark:border-zinc-800 p-3 hover:border-zinc-300 dark:hover:border-zinc-700 transition-colors"
                      >
                        {/* Avatar */}
                        {char.photoPreview ? (
                          <img
                            src={char.photoPreview}
                            alt={char.name}
                            className="h-10 w-10 rounded-full object-cover shrink-0"
                          />
                        ) : (
                          <div className="h-10 w-10 rounded-full bg-orange-100 dark:bg-orange-500/15 flex items-center justify-center shrink-0">
                            <User className="h-5 w-5 text-orange-500" />
                          </div>
                        )}
                        {/* Info */}
                        <button
                          type="button"
                          onClick={() => openEditCharacterDialog(char)}
                          className="flex-1 min-w-0 flex flex-col items-start text-left"
                        >
                          <span className="text-sm font-medium text-zinc-900 dark:text-zinc-100 truncate">
                            {char.name}
                          </span>
                          <div className="flex items-center gap-1.5 flex-wrap">
                            {char.role && (
                              <span className="text-xs text-zinc-500 dark:text-zinc-400 truncate">
                                {CHARACTER_ROLES.find((r) => r.value === char.role)?.label ?? char.role}
                              </span>
                            )}
                            {char.moralAlignment && (
                              <>
                                {char.role && <span className="text-zinc-300 dark:text-zinc-600">·</span>}
                                <span className="text-xs text-zinc-500 dark:text-zinc-400 truncate">
                                  {MORAL_ALIGNMENTS.find((m) => m.value === char.moralAlignment)?.label ?? char.moralAlignment}
                                </span>
                              </>
                            )}
                          </div>
                        </button>
                        {/* Delete */}
                        <button
                          type="button"
                          onClick={() => handleDeleteCharacter(char.tempId)}
                          disabled={createMutation.isPending}
                          className="shrink-0 flex items-center justify-center h-8 w-8 rounded-md text-zinc-400 hover:text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-500/10 transition-colors"
                          aria-label="Remove character"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* ── Adult Mode toggle ── */}
              <div className={`flex flex-row items-center justify-between rounded-lg border p-4 gap-4 transition-colors ${
                adultMode
                  ? "border-rose-200 dark:border-rose-900/50 bg-rose-50/50 dark:bg-rose-950/20"
                  : "border-zinc-200 dark:border-zinc-800"
              }`}>
                <div className="flex items-start gap-3 min-w-0">
                  <ShieldAlert className={`h-5 w-5 shrink-0 mt-0.5 ${
                    adultMode ? "text-rose-500" : "text-zinc-400 dark:text-zinc-500"
                  }`} />
                  <div className="flex flex-col gap-0.5 min-w-0">
                    <Label className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                      Adult Mode
                    </Label>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400">
                      {adultMode
                        ? "Content is restricted to adults (18+). Only Adult audience is selectable."
                        : "Content is suitable for general audiences. Only Kids and Teen audiences are selectable."}
                    </p>
                  </div>
                </div>
                <Switch
                  checked={adultMode}
                  onCheckedChange={setAdultMode}
                  disabled={createMutation.isPending}
                />
              </div>

              {/* ── Target Audience + Language (side-by-side) ── */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="flex flex-col gap-2">
                  <Label className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                    Target Audience <span className="text-rose-500">*</span>
                  </Label>
                  <Select value={targetAudience} onValueChange={setTargetAudience} disabled={createMutation.isPending}>
                    <SelectTrigger className="bg-zinc-50 dark:bg-zinc-950">
                      <SelectValue placeholder={
                        adultMode ? "Select adult audience" : "Select audience (Kids or Teen)"
                      } />
                    </SelectTrigger>
                    <SelectContent>
                      {availableAudiences.map((a) => (
                        <SelectItem key={a.value} value={a.value}>
                          {a.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <p className="text-xs text-zinc-400 dark:text-zinc-500">
                    {adultMode
                      ? "Adult mode is on — only Adult (18+) is available."
                      : "Adult mode is off — only Kids (8-12) and Teen (13-18) are available."}
                  </p>
                </div>

                <div className="flex flex-col gap-2">
                  <Label className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                    Language <span className="text-rose-500">*</span>
                  </Label>
                  <Select value={language} onValueChange={setLanguage} disabled={createMutation.isPending}>
                    <SelectTrigger className="bg-zinc-50 dark:bg-zinc-950">
                      <SelectValue placeholder="Select a language" />
                    </SelectTrigger>
                    <SelectContent>
                      {LANGUAGES.map((l) => (
                        <SelectItem key={l.value} value={l.value}>
                          {l.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <p className="text-xs text-zinc-400 dark:text-zinc-500 italic">
                    Language selection is coming soon
                  </p>
                </div>
              </div>

              {/* ── Category (multi-select 1-3, vertical like Target Audience) ── */}
              <div ref={categoryContainerRef} className="flex flex-col gap-2">
                <div className="flex items-center justify-between">
                  <Label className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                    Category <span className="text-rose-500">*</span>
                    <span className="ml-1.5 text-xs font-normal text-zinc-400 dark:text-zinc-500">
                      ({selectedCategories.length}/{MAX_CATEGORIES})
                    </span>
                  </Label>
                </div>

                {/* Selected categories (color badges) */}
                {selectedCategories.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {selectedCategories.map((cat) => (
                      <Badge
                        key={cat.id}
                        variant="secondary"
                        className="font-normal gap-1 pr-1 text-white border-0"
                        style={{
                          backgroundColor: cat.color || "#71717a",
                        }}
                      >
                        {cat.name}
                        {!createMutation.isPending && (
                          <button
                            type="button"
                            onClick={() => removeCategory(cat.id)}
                            className="ml-0.5 rounded-full hover:bg-white/20 p-0.5 transition-colors"
                            aria-label={`Remove ${cat.name}`}
                          >
                            <X className="h-3 w-3" />
                          </button>
                        )}
                      </Badge>
                    ))}
                  </div>
                )}

                {/* Search + dropdown */}
                <div className="relative">
                  <div className="relative">
                    <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-4 w-4 text-zinc-400 pointer-events-none" />
                    <Input
                      type="text"
                      placeholder={
                        selectedCategories.length >= MAX_CATEGORIES
                          ? "Maximum categories selected"
                          : "Search categories..."
                      }
                      value={categorySearch}
                      onChange={(e) => {
                        setCategorySearch(e.target.value);
                        setCategoryDropdownOpen(true);
                      }}
                      onFocus={() => setCategoryDropdownOpen(true)}
                      disabled={
                        createMutation.isPending ||
                        selectedCategories.length >= MAX_CATEGORIES
                      }
                      className="pl-9 bg-zinc-50 dark:bg-zinc-950 text-sm"
                    />
                    {categoriesLoading && (
                      <Loader2 className="absolute right-2.5 top-1/2 -translate-y-1/2 h-4 w-4 text-zinc-400 animate-spin" />
                    )}
                  </div>

                  {/* Dropdown results */}
                  {categoryDropdownOpen && (
                    <div className="absolute z-50 mt-1 w-full rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 shadow-lg overflow-hidden max-h-64 overflow-y-auto">
                      {filteredCategories.length === 0 ? (
                        <div className="px-3 py-3 text-sm text-zinc-400 dark:text-zinc-500 text-center">
                          {allCategories.length === 0
                            ? "No categories available"
                            : "No matching categories"}
                        </div>
                      ) : (
                        <div className="flex flex-col">
                          {filteredCategories.map((cat) => (
                            <div
                              key={cat.id}
                              className="flex items-center gap-2 px-3 py-2 hover:bg-zinc-50 dark:hover:bg-zinc-800 transition-colors group"
                            >
                              <button
                                type="button"
                                onClick={() => {
                                  addCategory(cat);
                                }}
                                disabled={
                                  createMutation.isPending ||
                                  selectedCategories.length >= MAX_CATEGORIES
                                }
                                className="flex items-center gap-2 flex-1 min-w-0 text-left"
                              >
                                <span
                                  className="h-3 w-3 rounded-full shrink-0"
                                  style={{ backgroundColor: cat.color || "#71717a" }}
                                  aria-hidden
                                />
                                <span className="text-sm text-zinc-700 dark:text-zinc-300 truncate">
                                  {cat.name}
                                </span>
                              </button>
                              {/* Description popover */}
                              {cat.description && cat.description !== "-" && (
                                <Popover>
                                  <PopoverTrigger asChild>
                                    <button
                                      type="button"
                                      className="shrink-0 flex items-center justify-center h-6 w-6 rounded-md text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-700 transition-colors"
                                      aria-label={`Description for ${cat.name}`}
                                      onClick={(e) => e.stopPropagation()}
                                    >
                                      <CircleHelp className="h-4 w-4" />
                                    </button>
                                  </PopoverTrigger>
                                  <PopoverContent
                                    side="left"
                                    align="center"
                                    className="w-64 text-sm"
                                  >
                                    <div className="flex flex-col gap-1.5">
                                      <div className="flex items-center gap-2">
                                        <span
                                          className="h-3 w-3 rounded-full"
                                          style={{ backgroundColor: cat.color || "#71717a" }}
                                        />
                                        <span className="font-semibold text-zinc-900 dark:text-zinc-100">
                                          {cat.name}
                                        </span>
                                      </div>
                                      <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
                                        {cat.description}
                                      </p>
                                    </div>
                                  </PopoverContent>
                                </Popover>
                              )}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
                <p className="text-xs text-zinc-400 dark:text-zinc-500">
                  Select {MIN_CATEGORIES}-{MAX_CATEGORIES} categories. Click the{" "}
                  <CircleHelp className="inline h-3 w-3 align-text-bottom" /> icon for details.
                </p>
              </div>

              {/* ── Tags (search via GET /tags + inline create on Enter) ── */}
              <div ref={tagContainerRef} className="flex flex-col gap-2">
                <Label className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                  Tags
                </Label>

                {/* Selected tags + inline input */}
                <div className="flex flex-wrap items-center gap-1.5 min-h-[2.5rem] rounded-md border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 px-2 py-1.5">
                  {selectedTags.map((tag) => (
                    <Badge
                      key={tag}
                      variant="secondary"
                      className="bg-orange-50 dark:bg-orange-500/10 text-orange-700 dark:text-orange-400 font-normal gap-1 pr-1"
                    >
                      {tag}
                      {!createMutation.isPending && (
                        <button
                          type="button"
                          onClick={() => removeTag(tag)}
                          className="ml-0.5 rounded-full hover:bg-orange-200 dark:hover:bg-orange-500/20 p-0.5 transition-colors"
                          aria-label={`Remove tag ${tag}`}
                        >
                          <X className="h-3 w-3" />
                        </button>
                      )}
                    </Badge>
                  ))}
                  <input
                    type="text"
                    placeholder={selectedTags.length === 0 ? "Search or create a tag..." : ""}
                    value={tagInput}
                    onChange={(e) => {
                      setTagInput(e.target.value);
                      setTagDropdownOpen(true);
                    }}
                    onKeyDown={handleTagKeyDown}
                    onFocus={() => setTagDropdownOpen(true)}
                    disabled={createMutation.isPending}
                    className="flex-1 min-w-[120px] bg-transparent border-0 outline-none text-sm text-zinc-800 dark:text-zinc-200 placeholder:text-zinc-400 dark:placeholder:text-zinc-500"
                  />
                  {tagSearching && (
                    <Loader2 className="h-4 w-4 text-zinc-400 animate-spin shrink-0" />
                  )}
                </div>

                {/* Search results dropdown */}
                {tagDropdownOpen && tagInput.trim().length > 0 && (
                  <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 shadow-lg overflow-hidden">
                    {tagResults.length > 0 && (
                      <div className="flex flex-col">
                        {tagResults.map((tag) => (
                          <button
                            key={tag.id}
                            type="button"
                            onClick={() => addTagFromSearch(tag)}
                            className="flex items-center justify-between px-3 py-2 text-sm text-zinc-700 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800 transition-colors text-left"
                          >
                            <span>{tag.name}</span>
                            {tag.book_count !== undefined && (
                              <span className="text-xs text-zinc-400">
                                {tag.book_count} books
                              </span>
                            )}
                          </button>
                        ))}
                      </div>
                    )}

                    {/* Create new tag option — show if no exact match in backend */}
                    {tagInput.trim().length > 0 && !tagExactMatchExists && (
                      <button
                        type="button"
                        onClick={() => {
                          addTag(tagInput.trim(), false);
                          setTagDropdownOpen(false);
                        }}
                        className="flex items-center gap-2 px-3 py-2 text-sm text-orange-600 dark:text-orange-400 hover:bg-orange-50 dark:hover:bg-orange-500/10 transition-colors text-left border-t border-zinc-100 dark:border-zinc-800 w-full"
                      >
                        <Plus className="h-4 w-4" />
                        Create <span className="font-medium">&ldquo;{tagInput.trim()}&rdquo;</span>
                      </button>
                    )}

                    {/* No results + no create option (exact match already selected) */}
                    {tagResults.length === 0 && tagExactMatchExists && (
                      <div className="px-3 py-2 text-sm text-zinc-400">
                        Tag already selected
                      </div>
                    )}
                  </div>
                )}
                <p className="text-xs text-zinc-400 dark:text-zinc-500">
                  Press Enter to add a tag. New tags will be created automatically when you publish.
                </p>
              </div>
            </div>
          </div>
        </div>
      </main>

      {/* ── Add/Edit Character Dialog ── */}
      <Dialog open={characterDialogOpen} onOpenChange={setCharacterDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>
              {editingCharacter ? "Edit Character" : "Add Character"}
            </DialogTitle>
            <DialogDescription>
              {editingCharacter
                ? "Update this character's details."
                : "Add a main character to your story."}
            </DialogDescription>
          </DialogHeader>

          <div className="flex flex-col gap-4 py-2">
            {/* Photo upload (circular) */}
            <div className="flex items-center gap-4">
              {charPhotoPreview ? (
                <div className="relative w-20 h-20 rounded-full overflow-hidden border border-zinc-200 dark:border-zinc-800 group shrink-0">
                  <img
                    src={charPhotoPreview}
                    alt="Character preview"
                    className="w-full h-full object-cover"
                  />
                  <div className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-1">
                    <button
                      type="button"
                      onClick={() => characterPhotoRef.current?.click()}
                      className="flex items-center justify-center w-7 h-7 rounded-full bg-white/90 dark:bg-zinc-900/90 text-zinc-700 dark:text-zinc-200 hover:bg-white dark:hover:bg-zinc-800 transition-colors"
                      title="Replace photo"
                    >
                      <Upload className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={handleCharPhotoClear}
                      className="flex items-center justify-center w-7 h-7 rounded-full bg-rose-500/90 text-white hover:bg-rose-500 transition-colors"
                      title="Remove photo"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => characterPhotoRef.current?.click()}
                  className="flex flex-col items-center justify-center w-20 h-20 rounded-full border-2 border-dashed border-zinc-300 dark:border-zinc-700 text-zinc-400 hover:text-orange-500 hover:border-orange-400 dark:hover:border-orange-500/50 hover:bg-orange-50/30 dark:hover:bg-orange-500/5 transition-all bg-zinc-50 dark:bg-zinc-900 shrink-0"
                >
                  <Upload className="h-5 w-5" />
                </button>
              )}
              <div className="flex flex-col gap-1">
                <span className="text-sm font-medium text-zinc-700 dark:text-zinc-300">
                  Photo
                </span>
                <span className="text-xs text-zinc-400 dark:text-zinc-500">
                  Optional. Square image recommended.
                </span>
              </div>
            </div>
            <input
              ref={characterPhotoRef}
              type="file"
              accept="image/*"
              onChange={(e) => handleCharPhotoSelect(e.target.files?.[0])}
              className="hidden"
              aria-hidden
            />

            {/* Name */}
            <div className="flex flex-col gap-2">
              <Label htmlFor="char-name" className="text-sm font-medium">
                Name <span className="text-rose-500">*</span>
              </Label>
              <Input
                id="char-name"
                type="text"
                placeholder="e.g. Elara Vance"
                value={charName}
                onChange={(e) => setCharName(e.target.value.slice(0, 100))}
                autoComplete="off"
              />
            </div>

            {/* Role + Moral Alignment (side-by-side) */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="flex flex-col gap-2">
                <Label className="text-sm font-medium">
                  Role
                </Label>
                <Select value={charRole} onValueChange={setCharRole}>
                  <SelectTrigger className="bg-zinc-50 dark:bg-zinc-950">
                    <SelectValue placeholder="Select a role" />
                  </SelectTrigger>
                  <SelectContent>
                    {CHARACTER_ROLES.map((r) => (
                      <SelectItem key={r.value} value={r.value}>
                        {r.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="flex flex-col gap-2">
                <Label className="text-sm font-medium">
                  Moral Alignment
                </Label>
                <Select value={charMoralAlignment} onValueChange={setCharMoralAlignment}>
                  <SelectTrigger className="bg-zinc-50 dark:bg-zinc-950">
                    <SelectValue placeholder="Select alignment" />
                  </SelectTrigger>
                  <SelectContent>
                    {MORAL_ALIGNMENTS.map((m) => (
                      <SelectItem key={m.value} value={m.value}>
                        {m.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            {/* Description */}
            <div className="flex flex-col gap-2">
              <Label htmlFor="char-description" className="text-sm font-medium">
                Description
              </Label>
              <Textarea
                id="char-description"
                placeholder="A brief description of the character..."
                rows={3}
                value={charDescription}
                onChange={(e) => setCharDescription(e.target.value.slice(0, 1000))}
                className="resize-none"
              />
            </div>
          </div>

          <DialogFooter className="gap-2">
            <Button
              variant="ghost"
              onClick={() => setCharacterDialogOpen(false)}
            >
              Cancel
            </Button>
            <Button
              className="bg-orange-500 hover:bg-orange-600 text-white"
              onClick={handleSaveCharacter}
              disabled={!charName.trim()}
            >
              {editingCharacter ? "Save Changes" : "Add Character"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── Image Crop Dialog (for character photo) ── */}
      <ImageCropDialog
        open={cropDialogOpen}
        onOpenChange={setCropDialogOpen}
        file={rawPhotoFile}
        onCropComplete={handleCropComplete}
        size={256}
        title="Crop Character Photo"
        description="Drag to reposition the photo. Use the slider to zoom in or out."
      />
    </>
  );
}
