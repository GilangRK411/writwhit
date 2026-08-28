"use client";

import { useState, useEffect, useCallback } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { updateBook, uploadBookCover, deleteBookCover, completeBook, removeBookTag, type UpdateBookPayload } from "@/lib/api/books";
import { ensureCsrfToken } from "@/lib/api/csrf";
import { ApiError, type BookResponse } from "@/types/api";

interface EditableBookFields {
  title: string;
  description: string;
  is_public: boolean;
  is_completed: boolean;
  // categories + tags are stored as raw string arrays for editing
  category_slugs: string[];
  tags: string[];
}

interface UseBookEditOptions {
  book: BookResponse;
  enabled: boolean;
}

function bookToFields(book: BookResponse): EditableBookFields {
  return {
    title: book.title ?? "",
    description: book.description ?? "",
    is_public: book.is_public ?? false,
    is_completed: book.is_completed ?? false,
    category_slugs: Array.isArray(book.categories)
      ? book.categories
          .map((c) => (typeof c === "string" ? c : c.slug || c.name))
          .filter(Boolean)
      : [],
    tags: Array.isArray(book.tags)
      ? book.tags.map((t) => (typeof t === "string" ? t : t.name)).filter(Boolean)
      : [],
  };
}

function fieldsEqual(a: EditableBookFields, b: EditableBookFields): boolean {
  return (
    a.title === b.title &&
    a.description === b.description &&
    a.is_public === b.is_public &&
    a.is_completed === b.is_completed &&
    JSON.stringify(a.category_slugs.slice().sort()) ===
      JSON.stringify(b.category_slugs.slice().sort()) &&
    JSON.stringify(a.tags.slice().sort()) === JSON.stringify(b.tags.slice().sort())
  );
}

/**
 * Hook for inline editing of book metadata on the book detail page.
 *
 * Usage:
 *   const {
 *     isEditing,        // true when in edit mode
 *     startEditing,     // enter edit mode
 *     cancelEditing,    // exit edit mode without saving
 *     saveChanges,      // PATCH /books/:id + exit edit mode on success
 *     isDirty,          // true if form values differ from book values
 *     submitting,       // true while PATCH is in-flight
 *     fields,           // current form values
 *     setField,         // update a single field
 *     coverFile,        // pending cover upload (File | null)
 *     coverPreview,     // object URL for cover preview
 *     handleCoverSelect,  // (file) => void — sets coverFile + preview
 *     handleCoverClear,   // () => void — clears pending cover (marks for deletion)
 *     coverAction,      // 'none' | 'replace' | 'remove'
 *   } = useBookEdit({ book, enabled: isAuthor });
 *
 * When `isAuthor` is false, the hook is inert (all functions are no-ops,
 * `isEditing` is always false).
 *
 * Caller is responsible for rendering the appropriate UI based on
 * `isEditing` — e.g. show <Input> elements when editing, plain text when not.
 */
export function useBookEdit({ book, enabled }: UseBookEditOptions) {
  const [isEditing, setIsEditing] = useState(false);
  const [fields, setFields] = useState<EditableBookFields>(() => bookToFields(book));
  const [submitting, setSubmitting] = useState(false);
  const [coverFile, setCoverFile] = useState<File | null>(null);
  const [coverPreview, setCoverPreview] = useState<string | null>(null);
  const [coverAction, setCoverAction] = useState<"none" | "replace" | "remove">("none");
  const queryClient = useQueryClient();

  // Reset form fields when the book prop changes (e.g. after refetch) and
  // we're NOT in edit mode (don't clobber user input mid-edit).
  useEffect(() => {
    if (!isEditing) {
      setFields(bookToFields(book));
      setCoverFile(null);
      setCoverPreview(null);
      setCoverAction("none");
    }
  }, [book, isEditing]);

  // Compute dirty state — compare current fields against the book's fields.
  const isDirty = !fieldsEqual(fields, bookToFields(book)) || coverAction !== "none";

  const startEditing = useCallback(() => {
    if (!enabled) return;
    setIsEditing(true);
  }, [enabled]);

  const cancelEditing = useCallback(() => {
    setIsEditing(false);
    setFields(bookToFields(book));
    setCoverFile(null);
    setCoverPreview(null);
    setCoverAction("none");
  }, [book]);

  const setField = useCallback(<K extends keyof EditableBookFields>(
    key: K,
    value: EditableBookFields[K]
  ) => {
    setFields((prev) => ({ ...prev, [key]: value }));
  }, []);

  const handleCoverSelect = useCallback((file: File) => {
    setCoverFile(file);
    setCoverAction("replace");
    // Create object URL for preview.
    const preview = URL.createObjectURL(file);
    setCoverPreview(preview);
  }, []);

  const handleCoverClear = useCallback(() => {
    // Clear any pending file.
    if (coverPreview) URL.revokeObjectURL(coverPreview);
    setCoverFile(null);
    setCoverPreview(null);
    // If book HAS a cover, mark for removal on save.
    if (book.cover_url || book.cover_gradient) {
      setCoverAction("remove");
    } else {
      setCoverAction("none");
    }
  }, [book.cover_url, book.cover_gradient, coverPreview]);

  const saveChanges = useCallback(async () => {
    if (!enabled || !book.id) return;
    setSubmitting(true);
    try {
      // Ensure CSRF token before any unsafe request.
      await ensureCsrfToken();

      // Build payload — only fields that changed.
      // NOTE: is_completed is NOT sent via PATCH /books/:id — it uses a
      // separate PATCH /books/:id/complete endpoint. We handle it separately
      // below.
      // NOTE: tags are NOT sent via PATCH /books/:id either — removing a tag
      // uses DELETE /books/:id/tags/:slug (per-tag). Adding tags uses the
      // PATCH endpoint with the tags array (only the new ones to add).
      const original = bookToFields(book);
      const payload: UpdateBookPayload = {};
      if (fields.title !== original.title) payload.title = fields.title;
      if (fields.description !== original.description) payload.description = fields.description;
      if (fields.is_public !== original.is_public) payload.is_public = fields.is_public;
      if (
        JSON.stringify(fields.category_slugs.slice().sort()) !==
        JSON.stringify(original.category_slugs.slice().sort())
      ) {
        payload.category_slugs = fields.category_slugs;
      }

      // Compute tag diffs: which tags were removed, which were added.
      const removedTags = original.tags.filter(
        (t) => !fields.tags.some((ft) => ft.toLowerCase() === t.toLowerCase())
      );
      const addedTags = fields.tags.filter(
        (t) => !original.tags.some((ot) => ot.toLowerCase() === t.toLowerCase())
      );

      // Only include tags in PATCH if there are NEW tags to add.
      // (PATCH sends the full tags array — backend will add any new ones.)
      if (addedTags.length > 0) {
        payload.tags = fields.tags;
      }

      // 1. PATCH book metadata (if any fields changed, including new tags).
      let updatedBook = book;
      if (Object.keys(payload).length > 0) {
        updatedBook = await updateBook(book.id, payload);
      }

      // 2. Handle cover action (upload or remove).
      if (coverAction === "replace" && coverFile) {
        updatedBook = await uploadBookCover(book.id, coverFile);
      } else if (coverAction === "remove") {
        updatedBook = await deleteBookCover(book.id);
      }

      // 3. Handle book status change (is_completed) via SEPARATE endpoint.
      if (fields.is_completed !== original.is_completed) {
        updatedBook = await completeBook(book.id);
      }

      // 4. Handle tag removals via DELETE /books/:id/tags/:slug (per tag).
      //    The backend expects the tag slug, not the name. We use the name
      //    as-is since the backend normalizes slug = lower(name).
      for (const tag of removedTags) {
        const slug = tag.toLowerCase().replace(/\s+/g, "-");
        console.log("[use-book-edit] removing tag:", tag, "→ slug:", slug);
        await removeBookTag(book.id, slug);
      }

      // Invalidate the book query so the page refetches fresh data.
      await queryClient.invalidateQueries({ queryKey: ["book", book.id] });
      await queryClient.invalidateQueries({ queryKey: ["books"] });

      toast.success("Book updated");
      // Exit edit mode (effect will sync fields from the new book prop).
      setIsEditing(false);
      setCoverFile(null);
      if (coverPreview) URL.revokeObjectURL(coverPreview);
      setCoverPreview(null);
      setCoverAction("none");
    } catch (err) {
      const message =
        err instanceof ApiError
          ? err.code === 0
            ? "Backend not reachable. Make sure your Go backend is running."
            : err.message
          : err instanceof Error
          ? err.message
          : "Failed to update book.";
      toast.error(message);
    } finally {
      setSubmitting(false);
    }
  }, [enabled, book, fields, coverAction, coverFile, coverPreview, queryClient]);

  // Toggle book completion status (ongoing → completed).
  // Uses PATCH /books/:id/complete endpoint.
  const toggleComplete = useCallback(async () => {
    if (!enabled || !book.id) return;
    setSubmitting(true);
    try {
      await ensureCsrfToken();
      const updatedBook = await completeBook(book.id);
      // Update local state + invalidate queries.
      setFields((prev) => ({ ...prev, is_completed: !prev.is_completed }));
      await queryClient.invalidateQueries({ queryKey: ["book", book.id] });
      await queryClient.invalidateQueries({ queryKey: ["books"] });
      toast.success(updatedBook.is_completed ? "Book marked as completed" : "Book resumed as ongoing");
    } catch (err) {
      const message =
        err instanceof ApiError
          ? err.code === 0
            ? "Backend not reachable. Make sure your Go backend is running."
            : err.message
          : "Failed to update book status.";
      toast.error(message);
    } finally {
      setSubmitting(false);
    }
  }, [enabled, book.id, queryClient]);

  return {
    isEditing,
    isDirty,
    submitting,
    fields,
    setField,
    startEditing,
    cancelEditing,
    saveChanges,
    toggleComplete,
    coverFile,
    coverPreview,
    coverAction,
    handleCoverSelect,
    handleCoverClear,
  };
}