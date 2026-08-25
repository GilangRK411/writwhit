"use client";

import { useState, useCallback, useMemo } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  updateBook,
  uploadBookCover,
  deleteBookCover,
  type UpdateBookPayload,
} from "@/lib/api/books";
import { ensureCsrfToken } from "@/lib/api/csrf";
import { ApiError, type BookResponse } from "@/types/api";

interface EditableBookFields {
  title: string;
  description: string;
  is_public: boolean;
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
    category_slugs: Array.isArray(book.categories)
      ? book.categories
          .map((c) => (typeof c === "string" ? c : c.slug || c.name))
          .filter(Boolean)
      : [],
    tags: Array.isArray(book.tags)
      ? book.tags
          .map((t) => (typeof t === "string" ? t : t.name))
          .filter(Boolean)
      : [],
  };
}

function fieldsEqual(
  a: EditableBookFields,
  b: EditableBookFields
): boolean {
  return (
    a.title === b.title &&
    a.description === b.description &&
    a.is_public === b.is_public &&
    JSON.stringify([...a.category_slugs].sort()) ===
      JSON.stringify([...b.category_slugs].sort()) &&
    JSON.stringify([...a.tags].sort()) ===
      JSON.stringify([...b.tags].sort())
  );
}

export function useBookEdit({
  book,
  enabled,
}: UseBookEditOptions) {
  const queryClient = useQueryClient();

  const [isEditing, setIsEditing] = useState(false);
  const [fields, setFields] = useState<EditableBookFields>(() =>
    bookToFields(book)
  );
  const [submitting, setSubmitting] = useState(false);

  const [coverFile, setCoverFile] = useState<File | null>(null);
  const [coverPreview, setCoverPreview] = useState<string | null>(null);
  const [coverAction, setCoverAction] = useState<
    "none" | "replace" | "remove"
  >("none");

  const originalFields = useMemo(() => bookToFields(book), [book]);

  const isDirty =
    !fieldsEqual(fields, originalFields) || coverAction !== "none";

  const startEditing = useCallback(() => {
    if (!enabled) return;

    // Take a fresh snapshot when entering edit mode.
    setFields(bookToFields(book));
    setCoverFile(null);
    setCoverPreview(null);
    setCoverAction("none");
    setIsEditing(true);
  }, [enabled, book]);

  const cancelEditing = useCallback(() => {
    setIsEditing(false);
    setFields(bookToFields(book));

    if (coverPreview) {
      URL.revokeObjectURL(coverPreview);
    }

    setCoverFile(null);
    setCoverPreview(null);
    setCoverAction("none");
  }, [book, coverPreview]);

  const setField = useCallback(
    <K extends keyof EditableBookFields>(
      key: K,
      value: EditableBookFields[K]
    ) => {
      setFields((prev) => ({
        ...prev,
        [key]: value,
      }));
    },
    []
  );

  const handleCoverSelect = useCallback((file: File) => {
    setCoverPreview((previousPreview) => {
      if (previousPreview) {
        URL.revokeObjectURL(previousPreview);
      }

      return URL.createObjectURL(file);
    });

    setCoverFile(file);
    setCoverAction("replace");
  }, []);

  const handleCoverClear = useCallback(() => {
    setCoverPreview((previousPreview) => {
      if (previousPreview) {
        URL.revokeObjectURL(previousPreview);
      }

      return null;
    });

    setCoverFile(null);

    if (book.cover_url || book.cover_gradient) {
      setCoverAction("remove");
    } else {
      setCoverAction("none");
    }
  }, [book.cover_url, book.cover_gradient]);

  const saveChanges = useCallback(async () => {
    if (!enabled || !book.id || submitting) return;

    setSubmitting(true);

    try {
      await ensureCsrfToken();

      const original = bookToFields(book);
      const payload: UpdateBookPayload = {};

      if (fields.title !== original.title) {
        payload.title = fields.title;
      }

      if (fields.description !== original.description) {
        payload.description = fields.description;
      }

      if (fields.is_public !== original.is_public) {
        payload.is_public = fields.is_public;
      }

      if (
        JSON.stringify([...fields.category_slugs].sort()) !==
        JSON.stringify([...original.category_slugs].sort())
      ) {
        payload.category_slugs = fields.category_slugs;
      }

      if (
        JSON.stringify([...fields.tags].sort()) !==
        JSON.stringify([...original.tags].sort())
      ) {
        payload.tags = fields.tags;
      }

      if (Object.keys(payload).length > 0) {
        await updateBook(book.id, payload);
      }

      if (coverAction === "replace" && coverFile) {
        await uploadBookCover(book.id, coverFile);
      } else if (coverAction === "remove") {
        await deleteBookCover(book.id);
      }

      await queryClient.invalidateQueries({
        queryKey: ["book", book.id],
      });

      await queryClient.invalidateQueries({
        queryKey: ["books"],
      });

      toast.success("Book updated");

      if (coverPreview) {
        URL.revokeObjectURL(coverPreview);
      }

      setIsEditing(false);
      setCoverFile(null);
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
  }, [
    enabled,
    book,
    fields,
    coverAction,
    coverFile,
    coverPreview,
    submitting,
    queryClient,
  ]);

  return {
    isEditing,
    isDirty,
    submitting,
    fields,
    setField,
    startEditing,
    cancelEditing,
    saveChanges,
    coverFile,
    coverPreview,
    coverAction,
    handleCoverSelect,
    handleCoverClear,
  };
}