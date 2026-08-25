"use client";

import { useState, useEffect, useRef } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Loader2, Upload, X, ImageIcon } from "lucide-react";
import { toast } from "sonner";
import { useQueryClient } from "@tanstack/react-query";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import {
  createCharacter,
  updateCharacter,
  uploadCharacterPhoto,
  deleteCharacterPhoto,
} from "@/lib/api/characters";
import { ApiError, type BookCharacterResponse } from "@/types/api";

const ROLE_SUGGESTIONS = [
  "Protagonist",
  "Antagonist",
  "Deuteragonist",
  "Supporting",
  "Minor",
];

const characterSchema = z.object({
  name: z
    .string()
    .min(1, "Name is required")
    .max(200, "Name must be 200 characters or less"),
  description: z
    .string()
    .max(2000, "Description must be 2000 characters or less")
    .optional()
    .or(z.literal("")),
  role: z
    .string()
    .max(64, "Role must be 64 characters or less")
    .optional()
    .or(z.literal("")),
});

type CharacterFormValues = z.infer<typeof characterSchema>;

interface CharacterFormDialogProps {
  bookId: string;
  /** When set, the dialog is in edit mode (pre-fills the form). */
  character?: BookCharacterResponse | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/**
 * Dialog for creating OR editing a book character.
 *
 * Create mode: POST /books/:bookId/characters body {name, description?, role?}
 * Edit mode:   PATCH /characters/:id body {name?, description?, role?}
 *
 * Photo upload (edit mode only):
 * - POST /characters/:id/photo (multipart/form-data) → {photo_url}
 * - DELETE /characters/:id/photo → 204
 */
export function CharacterFormDialog({
  bookId,
  character,
  open,
  onOpenChange,
}: CharacterFormDialogProps) {
  const isEdit = Boolean(character);
  const [submitting, setSubmitting] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const queryClient = useQueryClient();

  const form = useForm<CharacterFormValues>({
    resolver: zodResolver(characterSchema),
    defaultValues: {
      name: "",
      description: "",
      role: "",
    },
  });

  // Pre-fill form when dialog opens / character changes.
  useEffect(() => {
    if (open) {
      form.reset({
        name: character?.name ?? "",
        description: character?.description ?? "",
        role: character?.role ?? "",
      });
      setPhotoUrl(character?.photo_url ?? null);
    }
  }, [open, character, form]);

  async function handleSubmit(values: CharacterFormValues) {
    setSubmitting(true);
    try {
      if (isEdit && character) {
        await updateCharacter(character.id, {
          name: values.name,
          description: values.description || undefined,
          role: values.role || undefined,
        });
        toast.success("Character updated");
      } else {
        await createCharacter(bookId, {
          name: values.name,
          description: values.description || undefined,
          role: values.role || undefined,
        });
        toast.success("Character created");
      }
      await queryClient.invalidateQueries({ queryKey: ["characters", bookId] });
      onOpenChange(false);
    } catch (err) {
      const message =
        err instanceof ApiError
          ? err.code === 0
            ? "Backend not reachable. Make sure your Go backend is running."
            : err.message
          : "Failed to save character. Please try again.";
      toast.error(message);
    } finally {
      setSubmitting(false);
    }
  }

  async function handlePhotoUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file || !character) return;
    setUploadingPhoto(true);
    try {
      const result = await uploadCharacterPhoto(character.id, file);
      setPhotoUrl(result.photo_url);
      await queryClient.invalidateQueries({ queryKey: ["characters", bookId] });
      toast.success("Photo uploaded");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Photo upload failed");
    } finally {
      setUploadingPhoto(false);
      // Reset file input so the same file can be selected again.
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }

  async function handlePhotoDelete() {
    if (!character) return;
    setUploadingPhoto(true);
    try {
      await deleteCharacterPhoto(character.id);
      setPhotoUrl(null);
      await queryClient.invalidateQueries({ queryKey: ["characters", bookId] });
      toast.success("Photo removed");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to remove photo");
    } finally {
      setUploadingPhoto(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{isEdit ? "Edit character" : "New character"}</DialogTitle>
          <DialogDescription>
            {isEdit
              ? "Update this character's details. Photo can be uploaded below."
              : "Add a main character to this book."}
          </DialogDescription>
        </DialogHeader>

        <Form {...form}>
          <form
            onSubmit={form.handleSubmit(handleSubmit)}
            className="flex flex-col gap-4"
          >
            {/* Photo preview + upload (edit mode only) */}
            {isEdit && (
              <div className="flex items-center gap-3">
                <div className="relative h-20 w-20 rounded-lg overflow-hidden border border-zinc-200 dark:border-zinc-800 bg-zinc-100 dark:bg-zinc-900 shrink-0">
                  {photoUrl ? (
                    <img
                      src={photoUrl}
                      alt={form.watch("name") || "Character"}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="h-full w-full flex items-center justify-center text-zinc-400">
                      <ImageIcon className="h-6 w-6" />
                    </div>
                  )}
                </div>
                <div className="flex flex-col gap-2">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    onChange={handlePhotoUpload}
                    className="hidden"
                    id="character-photo-input"
                  />
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={uploadingPhoto}
                    onClick={() => fileInputRef.current?.click()}
                  >
                    {uploadingPhoto ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Upload className="h-4 w-4" />
                    )}
                    {photoUrl ? "Change photo" : "Upload photo"}
                  </Button>
                  {photoUrl && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      disabled={uploadingPhoto}
                      onClick={handlePhotoDelete}
                      className="text-rose-600 hover:text-rose-700 hover:bg-rose-50 dark:hover:bg-rose-500/10"
                    >
                      <X className="h-4 w-4" />
                      Remove
                    </Button>
                  )}
                </div>
              </div>
            )}

            {/* Name */}
            <FormField
              control={form.control}
              name="name"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Name *</FormLabel>
                  <FormControl>
                    <Input
                      {...field}
                      placeholder="e.g. Aria Stark"
                      disabled={submitting}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            {/* Role */}
            <FormField
              control={form.control}
              name="role"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Role</FormLabel>
                  <FormControl>
                    <Input
                      {...field}
                      list="character-roles"
                      placeholder="e.g. Protagonist"
                      disabled={submitting}
                    />
                  </FormControl>
                  <datalist id="character-roles">
                    {ROLE_SUGGESTIONS.map((r) => (
                      <option key={r} value={r} />
                    ))}
                  </datalist>
                  <FormMessage />
                </FormItem>
              )}
            />

            {/* Description */}
            <FormField
              control={form.control}
              name="description"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Description</FormLabel>
                  <FormControl>
                    <Textarea
                      {...field}
                      placeholder="A short description of this character..."
                      rows={3}
                      disabled={submitting}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <DialogFooter className="gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => onOpenChange(false)}
                disabled={submitting}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={submitting}
                className="bg-orange-500 hover:bg-orange-600 text-white"
              >
                {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                {isEdit ? "Save changes" : "Create character"}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
