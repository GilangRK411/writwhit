"use client";

import { useState, useRef } from "react";
import { useMutation } from "@tanstack/react-query";
import {
  Loader2,
  Upload,
  ImageIcon,
  Plus,
  Trash2,
  User,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { Navbar } from "@/components/layouts/navbar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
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
import { ROUTES, navigate } from "@/lib/router";
import { ApiError } from "@/types/api";

// ─── Types ──────────────────────────────────────────────────────────────
interface PendingCharacter {
  tempId: string;
  name: string;
  role: string;
  description: string;
  photo: File | null;
  photoPreview: string | null;
}

// ─── Constants (dummy options) ──────────────────────────────────────────
const TARGET_AUDIENCES = [
  { value: "all", label: "All Ages" },
  { value: "kids", label: "Kids (8-12)" },
  { value: "teen", label: "Teen (13-18)" },
  { value: "young-adult", label: "Young Adult (18-25)" },
  { value: "adult", label: "Adult (18+)" },
];

const CATEGORIES = [
  { value: "fantasy", label: "Fantasy" },
  { value: "romance", label: "Romance" },
  { value: "scifi", label: "Science Fiction" },
  { value: "mystery", label: "Mystery" },
  { value: "thriller", label: "Thriller" },
  { value: "horror", label: "Horror" },
  { value: "historical", label: "Historical Fiction" },
  { value: "adventure", label: "Adventure" },
  { value: "literary", label: "Literary" },
  { value: "drama", label: "Drama" },
];

// ─── Page ───────────────────────────────────────────────────────────────
export default function CreateBookPage() {
  const coverFileRef = useRef<HTMLInputElement>(null);
  const characterPhotoRef = useRef<HTMLInputElement>(null);

  // Book fields
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [coverFile, setCoverFile] = useState<File | null>(null);
  const [coverPreview, setCoverPreview] = useState<string | null>(null);

  // Dummy fields (not sent to API yet)
  const [targetAudience, setTargetAudience] = useState("");
  const [category, setCategory] = useState("");
  const [tags, setTags] = useState("");
  const [language, setLanguage] = useState("");

  // Characters list
  const [characters, setCharacters] = useState<PendingCharacter[]>([]);
  const [characterDialogOpen, setCharacterDialogOpen] = useState(false);
  const [editingCharacter, setEditingCharacter] = useState<PendingCharacter | null>(null);

  // Character form state (inside dialog)
  const [charName, setCharName] = useState("");
  const [charRole, setCharRole] = useState("");
  const [charDescription, setCharDescription] = useState("");
  const [charPhoto, setCharPhoto] = useState<File | null>(null);
  const [charPhotoPreview, setCharPhotoPreview] = useState<string | null>(null);

  // ── Cover handlers ──
  function handleCoverSelect(file: File | undefined) {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      toast.error("Please select an image file");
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
  function handleCharPhotoSelect(file: File | undefined) {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      toast.error("Please select an image file");
      return;
    }
    setCharPhoto(file);
    setCharPhotoPreview(URL.createObjectURL(file));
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
      role: charRole.trim(),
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
      if (!title.trim()) {
        throw new Error("Title is required");
      }

      // 1. Create the book
      const book = await createBook({
        title: title.trim(),
        description: description.trim() || undefined,
        is_public: true,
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
      navigate(ROUTES.CREATE_BOOK_CHAPTER);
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
  const canPublish = title.trim().length > 0 && !createMutation.isPending;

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
                {coverPreview ? (
                  <div className="relative w-full max-w-[280px] aspect-[3/4] rounded-xl overflow-hidden border border-zinc-200 dark:border-zinc-800 group mx-auto lg:mx-0">
                    <img
                      src={coverPreview}
                      alt="Cover preview"
                      className="w-full h-full object-cover"
                    />
                    <button
                      type="button"
                      onClick={handleCoverClear}
                      disabled={createMutation.isPending}
                      className="absolute inset-0 flex items-center justify-center bg-black/50 opacity-0 group-hover:opacity-100 transition-opacity text-white text-xs font-medium gap-1.5"
                    >
                      <Trash2 className="h-4 w-4" />
                      Remove Cover
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => coverFileRef.current?.click()}
                    disabled={createMutation.isPending}
                    className="flex flex-col items-center justify-center gap-2 w-full max-w-[280px] aspect-[3/4] rounded-xl border border-dashed border-zinc-300 dark:border-zinc-700 text-zinc-400 hover:text-orange-500 hover:border-orange-300 dark:hover:border-orange-500/50 transition-colors bg-white dark:bg-zinc-900 mx-auto lg:mx-0"
                  >
                    <ImageIcon className="h-10 w-10" />
                    <span className="text-sm font-medium">Add Cover Image</span>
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
                <p className="text-xs text-zinc-400 dark:text-zinc-500 text-center lg:text-left italic">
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
                    Title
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
                          {char.role && (
                            <span className="text-xs text-zinc-500 dark:text-zinc-400 truncate">
                              {char.role}
                            </span>
                          )}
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

              {/* ── Target Audience ── */}
              <div className="flex flex-col gap-2">
                <Label className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                  Target Audience <span className="text-rose-500">*</span>
                </Label>
                <Select value={targetAudience} onValueChange={setTargetAudience} disabled={createMutation.isPending}>
                  <SelectTrigger className="bg-zinc-50 dark:bg-zinc-950">
                    <SelectValue placeholder="Select target audience" />
                  </SelectTrigger>
                  <SelectContent>
                    {TARGET_AUDIENCES.map((a) => (
                      <SelectItem key={a.value} value={a.value}>
                        {a.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {/* ── Category + Tags (side-by-side) ── */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="flex flex-col gap-2">
                  <Label className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                    Category
                  </Label>
                  <Select value={category} onValueChange={setCategory} disabled={createMutation.isPending}>
                    <SelectTrigger className="bg-zinc-50 dark:bg-zinc-950">
                      <SelectValue placeholder="Select a category" />
                    </SelectTrigger>
                    <SelectContent>
                      {CATEGORIES.map((c) => (
                        <SelectItem key={c.value} value={c.value}>
                          {c.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="flex flex-col gap-2">
                  <Label htmlFor="book-tags" className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                    Tags
                  </Label>
                  <Input
                    id="book-tags"
                    type="text"
                    placeholder="Type and press enter"
                    value={tags}
                    onChange={(e) => setTags(e.target.value)}
                    disabled={createMutation.isPending}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") e.preventDefault();
                    }}
                  />
                </div>
              </div>

              {/* ── Language ── */}
              <div className="flex flex-col gap-2">
                <Label className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                  Language
                </Label>
                <Select value={language} onValueChange={setLanguage} disabled={createMutation.isPending}>
                  <SelectTrigger className="bg-zinc-50 dark:bg-zinc-950">
                    <SelectValue placeholder="Select a language" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="en">English</SelectItem>
                    <SelectItem value="id">Indonesian</SelectItem>
                    <SelectItem value="es">Spanish</SelectItem>
                    <SelectItem value="fr">French</SelectItem>
                    <SelectItem value="de">German</SelectItem>
                    <SelectItem value="ja">Japanese</SelectItem>
                    <SelectItem value="ko">Korean</SelectItem>
                    <SelectItem value="zh">Chinese</SelectItem>
                  </SelectContent>
                </Select>
                <p className="text-xs text-zinc-400 dark:text-zinc-500 italic">
                  Language selection is coming soon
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
                  <button
                    type="button"
                    onClick={handleCharPhotoClear}
                    className="absolute inset-0 flex items-center justify-center bg-black/50 opacity-0 group-hover:opacity-100 transition-opacity text-white"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => characterPhotoRef.current?.click()}
                  className="flex items-center justify-center w-20 h-20 rounded-full border border-dashed border-zinc-300 dark:border-zinc-700 text-zinc-400 hover:text-orange-500 hover:border-orange-300 dark:hover:border-orange-500/50 transition-colors shrink-0"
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

            {/* Role */}
            <div className="flex flex-col gap-2">
              <Label htmlFor="char-role" className="text-sm font-medium">
                Role
              </Label>
              <Input
                id="char-role"
                type="text"
                placeholder="e.g. Protagonist"
                value={charRole}
                onChange={(e) => setCharRole(e.target.value.slice(0, 100))}
                autoComplete="off"
                list="role-suggestions"
              />
              <datalist id="role-suggestions">
                <option value="Protagonist" />
                <option value="Antagonist" />
                <option value="Deuteragonist" />
                <option value="Supporting" />
                <option value="Minor" />
              </datalist>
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
    </>
  );
}
