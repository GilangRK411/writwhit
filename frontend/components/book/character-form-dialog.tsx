"use client";

import { useState, useEffect, useRef } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Loader2, Upload, X, ImageIcon } from "lucide-react";
import { toast } from "sonner";
import { isAllowedImageType } from "@/components/common/image-compress";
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
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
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
import { ImageCropDialog } from "@/components/common/image-crop-dialog";
import { ApiError, type BookCharacterResponse } from "@/types/api";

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

// Helper: convert stored value → human-readable label
export function roleLabel(value?: string | null): string {
  if (!value) return "";
  return CHARACTER_ROLES.find((r) => r.value === value)?.label ?? value;
}
export function moralAlignmentLabel(value?: string | null): string {
  if (!value) return "";
  return MORAL_ALIGNMENTS.find((m) => m.value === value)?.label ?? value;
}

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
  moral_alignment: z
    .string()
    .max(64, "Moral alignment must be 64 characters or less")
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
 * Create mode: POST /books/:bookId/characters body {name, description?, role?, moral_alignment?}
 * Edit mode:   PATCH /characters/:id body {name?, description?, role?, moral_alignment?}

 */
export function CharacterFormDialog({
  bookId,
  character,
  open,
  onOpenChange,
}: CharacterFormDialogProps) {
  const isEdit = Boolean(character);
  const [submitting, setSubmitting] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const queryClient = useQueryClient();

  // ── Photo state ──
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const [pendingPhotoFile, setPendingPhotoFile] = useState<File | null>(null);
  const [photoRemoved, setPhotoRemoved] = useState(false);

  // ── Crop dialog state ──
  const [cropDialogOpen, setCropDialogOpen] = useState(false);
  const [rawPhotoFile, setRawPhotoFile] = useState<File | null>(null);
  const prevPhotoUrlRef = useRef<string | null>(null);

  const form = useForm<CharacterFormValues>({
    resolver: zodResolver(characterSchema),
    defaultValues: {
      name: "",
      description: "",
      role: "",
      moral_alignment: "",
    },
  });

  // Pre-fill form when dialog opens / character changes.
  useEffect(() => {
    if (open) {
      form.reset({
        name: character?.name ?? "",
        description: character?.description ?? "",
        role: character?.role ?? "",
        moral_alignment: character?.moral_alignment ?? "",
      });
      setPhotoUrl(character?.photo_url ?? null);
      prevPhotoUrlRef.current = character?.photo_url ?? null;
      setPendingPhotoFile(null);
      setPhotoRemoved(false);
    }
  }, [open, character, form]);

  // ── File input → open crop dialog ──
  function handleFileSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!isAllowedImageType(file)) {
      toast.error("Format tidak didukung. Gunakan JPG, PNG, WebP, atau GIF.");
      return;
    }
    setRawPhotoFile(file);
    setCropDialogOpen(true);
    if (fileInputRef.current) fileInputRef.current.value = "";
  }

  // ── Crop complete → buffer locally ──
  function handleCropComplete(result: { file: File; previewUrl: string }) {
    if (photoUrl && photoUrl.startsWith("blob:")) {
      URL.revokeObjectURL(photoUrl);
    }
    setPendingPhotoFile(result.file);
    setPhotoUrl(result.previewUrl);
    setPhotoRemoved(false);
    setRawPhotoFile(null);
  }

  // ── Remove photo (buffer locally) ──
  function handlePhotoRemove() {
    if (photoUrl && photoUrl.startsWith("blob:")) {
      URL.revokeObjectURL(photoUrl);
    }
    setPhotoUrl(null);
    setPendingPhotoFile(null);
    if (isEdit && character?.photo_url) {
      setPhotoRemoved(true);
    }
  }

  async function handleSubmit(values: CharacterFormValues) {
    setSubmitting(true);
    try {
      let savedCharacter: BookCharacterResponse | null = null;

      if (isEdit && character) {
        // ── Edit mode: update character ──
        savedCharacter = await updateCharacter(character.id, {
          name: values.name,
          description: values.description || undefined,
          role: values.role || undefined,
          moral_alignment: values.moral_alignment || undefined,
        });

        if (pendingPhotoFile) {
          try {
            await uploadCharacterPhoto(character.id, pendingPhotoFile);
          } catch (err) {
            console.warn("[character] photo upload failed:", err);
            toast.warning("Character updated, but photo upload failed", {
              description: "You can try uploading the photo again later.",
            });
          }
        } else if (photoRemoved) {
          try {
            await deleteCharacterPhoto(character.id);
          } catch (err) {
            console.warn("[character] photo delete failed:", err);
          }
        }

        toast.success("Character updated");
      } else {
        // ── Create mode: create character first ──
        savedCharacter = await createCharacter(bookId, {
          name: values.name,
          description: values.description || undefined,
          role: values.role || undefined,
          moral_alignment: values.moral_alignment || undefined,
        });

        if (pendingPhotoFile) {
          try {
            await uploadCharacterPhoto(savedCharacter.id, pendingPhotoFile);
          } catch (err) {
            console.warn("[character] photo upload failed:", err);
            toast.warning("Character created, but photo upload failed", {
              description: "You can try uploading the photo again later.",
            });
          }
        }

        toast.success("Character created");
      }

      await queryClient.invalidateQueries({ queryKey: ["characters", bookId] });
      onOpenChange(false);
    } catch (err) {
      const message =
        err instanceof ApiError
          ? err.code === 0
            ? "Server not reachable, try again later."
            : err.message
          : "Failed to save character. Please try again.";
      toast.error(message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{isEdit ? "Edit character" : "New character"}</DialogTitle>
            <DialogDescription>
              {isEdit
                ? "Update this character's details. Photo can be changed below."
                : "Add a main character to this book."}
            </DialogDescription>
          </DialogHeader>

          <Form {...form}>
            <form
              onSubmit={form.handleSubmit(handleSubmit)}
              className="flex flex-col gap-4"
            >
              {/* Photo preview + upload (available in both create + edit) */}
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
                    onChange={handleFileSelect}
                    className="hidden"
                    id="character-photo-input"
                  />
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={submitting}
                    onClick={() => fileInputRef.current?.click()}
                  >
                    <Upload className="h-4 w-4" />
                    {photoUrl ? "Change photo" : "Upload photo"}
                  </Button>
                  {photoUrl && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      disabled={submitting}
                      onClick={handlePhotoRemove}
                      className="text-rose-600 hover:text-rose-700 hover:bg-rose-50 dark:hover:bg-rose-500/10"
                    >
                      <X className="h-4 w-4" />
                      Remove
                    </Button>
                  )}
                </div>
              </div>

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

              {/* Role + Moral Alignment (side-by-side dropdowns) */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <FormField
                  control={form.control}
                  name="role"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Role</FormLabel>
                      <Select
                        value={field.value ?? ""}
                        onValueChange={field.onChange}
                        disabled={submitting}
                      >
                        <FormControl>
                          <SelectTrigger>
                            <SelectValue placeholder="Select a role" />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          {CHARACTER_ROLES.map((r) => (
                            <SelectItem key={r.value} value={r.value}>
                              {r.label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="moral_alignment"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Moral Alignment</FormLabel>
                      <Select
                        value={field.value ?? ""}
                        onValueChange={field.onChange}
                        disabled={submitting}
                      >
                        <FormControl>
                          <SelectTrigger>
                            <SelectValue placeholder="Select alignment" />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          {MORAL_ALIGNMENTS.map((m) => (
                            <SelectItem key={m.value} value={m.value}>
                              {m.label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>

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

      {/* ── Image Crop Dialog (circular crop + zoom + WebP) ── */}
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