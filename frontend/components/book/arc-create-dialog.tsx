"use client";

import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { z } from "zod";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { createArc, updateArc } from "@/lib/api/arcs";
import type { ArcResponse } from "@/types/api";
import { ApiError } from "@/types/api";

const formSchema = z.object({
  title: z
    .string()
    .min(1, "Title is required")
    .max(200, "Title must be 200 characters or fewer"),
  description: z
    .string()
    .max(2000, "Description must be 2000 characters or fewer")
    .optional()
    .or(z.literal("")),
  color: z
    .string()
    .regex(/^#[0-9a-fA-F]{6}$/, "Color must be a hex like #ea580c")
    .optional()
    .or(z.literal("")),
  order: z
    .union([z.string(), z.number()])
    .optional()
    .transform((v) => (v === "" || v === undefined || v === null ? undefined : Number(v)))
    .refine((v) => v === undefined || (Number.isFinite(v) && v >= 0), {
      message: "Order must be a non-negative number",
    }),
});

type FormValues = z.input<typeof formSchema>;

interface ArcCreateDialogProps {
  bookId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** If provided, the dialog acts as an edit form for this arc. Otherwise, create mode. */
  arc?: ArcResponse | null;
}

/**
 * Dialog with a react-hook-form + zod form for creating or editing a Story Arc.
 *
 * - Create mode (default): calls createArc(bookId, body) → 201.
 * - Edit mode (when `arc` prop is provided): calls updateArc(arc.id, body) → 200.
 *
 * On success: invalidates ["arcs", bookId], surfaces a sonner toast, closes.
 */
export function ArcCreateDialog({
  bookId,
  open,
  onOpenChange,
  arc,
}: ArcCreateDialogProps) {
  const queryClient = useQueryClient();
  const isEdit = !!arc;

  const form = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      title: "",
      description: "",
      color: "#ea580c",
      order: "",
    },
    mode: "onSubmit",
  });

  // Reset the form when the dialog opens — pre-fills from `arc` in edit mode.
  useEffect(() => {
    if (open) {
      form.reset({
        title: arc?.title ?? "",
        description: arc?.description ?? "",
        color: arc?.color && /^#[0-9a-fA-F]{6}$/.test(arc.color) ? arc.color : "#ea580c",
        order:
          arc?.order !== undefined && arc?.order !== null ? String(arc.order) : "",
      });
    }
  }, [open, arc, form]);

  const mutation = useMutation({
    mutationFn: async (values: FormValues) => {
      const body: {
        title: string;
        description?: string | null;
        color?: string | null;
        order?: number;
      } = { title: values.title.trim() };
      if (values.description && values.description.trim()) {
        body.description = values.description.trim();
      } else if (isEdit) {
        // Allow clearing the description on edit.
        body.description = null;
      }
      if (values.color && values.color.trim()) {
        body.color = values.color.trim();
      }
      if (values.order !== undefined && Number.isFinite(values.order)) {
        body.order = values.order;
      }
      if (isEdit && arc) {
        return updateArc(arc.id, body);
      }
      return createArc(bookId, body);
    },
    onSuccess: () => {
      toast.success(isEdit ? "Arc updated" : "Arc created", {
        description: isEdit
          ? "Your changes are saved."
          : "Your new story arc is ready to group chapters.",
      });
      queryClient.invalidateQueries({ queryKey: ["arcs", bookId] });
      onOpenChange(false);
    },
    onError: (err: unknown) => {
      const message =
        err instanceof ApiError
          ? err.code === 0
            ? "Backend not reachable. Make sure your Go backend is running on port 8080."
            : err.message
          : "Something went wrong. Please try again.";
      toast.error(isEdit ? "Couldn't update arc" : "Couldn't create arc", {
        description: message,
      });
    },
  });

  const onSubmit = (values: FormValues) => {
    mutation.mutate(values);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>
            {isEdit ? "Edit Story Arc" : "Create a Story Arc"}
          </DialogTitle>
          <DialogDescription>
            Group related chapters together — e.g. an act, season, or
            storyline arc.
          </DialogDescription>
        </DialogHeader>

        <Form {...form}>
          <form
            onSubmit={form.handleSubmit(onSubmit)}
            className="space-y-4"
            noValidate
          >
            <FormField
              control={form.control}
              name="title"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Title</FormLabel>
                  <FormControl>
                    <Input
                      placeholder="e.g. The Ember Rebellion"
                      autoComplete="off"
                      {...field}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="description"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Description (optional)</FormLabel>
                  <FormControl>
                    <Textarea
                      placeholder="What happens in this arc?"
                      rows={3}
                      {...field}
                    />
                  </FormControl>
                  <FormDescription>Max 2000 characters.</FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />

            <div className="grid grid-cols-2 gap-4">
              <FormField
                control={form.control}
                name="color"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Color (optional)</FormLabel>
                    <div className="flex items-center gap-2">
                      <FormControl>
                        <Input
                          type="color"
                          className="h-9 w-12 p-1 cursor-pointer"
                          {...field}
                        />
                      </FormControl>
                      <Input
                        placeholder="#ea580c"
                        value={field.value ?? ""}
                        onChange={field.onChange}
                        onBlur={field.onBlur}
                        className="flex-1"
                      />
                    </div>
                    <FormDescription>Used for the arc dot.</FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="order"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Order (optional)</FormLabel>
                    <FormControl>
                      <Input
                        type="number"
                        min={0}
                        placeholder="0"
                        {...field}
                        value={field.value ?? ""}
                      />
                    </FormControl>
                    <FormDescription>Lower comes first.</FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            <DialogFooter className="pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => onOpenChange(false)}
                disabled={mutation.isPending}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                className="bg-orange-500 hover:bg-orange-600 text-white"
                disabled={mutation.isPending}
              >
                {mutation.isPending && (
                  <Loader2 className="h-4 w-4 animate-spin" />
                )}
                {isEdit ? "Save Changes" : "Create Arc"}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
