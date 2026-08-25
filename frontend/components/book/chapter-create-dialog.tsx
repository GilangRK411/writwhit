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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { createChapter } from "@/lib/api/chapter";
import type { ArcResponse } from "@/types/api";
import { ApiError } from "@/types/api";

const formSchema = z.object({
  title: z
    .string()
    .min(1, "Title is required")
    .max(200, "Title must be 200 characters or fewer"),
  summary: z
    .string()
    .max(1000, "Summary must be 1000 characters or fewer")
    .optional()
    .or(z.literal("")),
  order: z
    .union([z.string(), z.number()])
    .optional()
    .transform((v) => (v === "" || v === undefined || v === null ? undefined : Number(v)))
    .refine((v) => v === undefined || (Number.isFinite(v) && v >= 0), {
      message: "Order must be a non-negative number",
    }),
  // arc_id uses a sentinel value "__none__" for "no arc" because Radix Select
  // doesn't accept empty string as a value. We strip it to null below.
  arc_id: z.string().optional().default("__none__"),
});

type FormValues = z.input<typeof formSchema>;

interface ChapterCreateDialogProps {
  bookId: string;
  arcs: ArcResponse[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

const NO_ARC_VALUE = "__none__";

/**
 * Dialog with a react-hook-form + zod form for creating a new Chapter.
 * The arc selector is a shadcn Select populated from the parent's `arcs`
 * prop, with a "No arc (standalone)" option as the first/default.
 *
 * On submit: calls createChapter(bookId, body), invalidates ["chapters", bookId],
 * surfaces a sonner toast, and closes the dialog.
 */
export function ChapterCreateDialog({
  bookId,
  arcs,
  open,
  onOpenChange,
}: ChapterCreateDialogProps) {
  const queryClient = useQueryClient();

  const form = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      title: "",
      summary: "",
      order: "",
      arc_id: NO_ARC_VALUE,
    },
    mode: "onSubmit",
  });

  // Reset the form when the dialog closes / reopens.
  useEffect(() => {
    if (!open) {
      form.reset({
        title: "",
        summary: "",
        order: "",
        arc_id: NO_ARC_VALUE,
      });
    }
  }, [open, form]);

  const mutation = useMutation({
    mutationFn: async (values: FormValues) => {
      const body: {
        title: string;
        summary?: string;
        order?: number;
        arc_id?: string | null;
      } = { title: values.title.trim() };
      if (values.summary && values.summary.trim()) {
        body.summary = values.summary.trim();
      }
      if (values.order !== undefined && Number.isFinite(values.order)) {
        body.order = values.order;
      }
      // Map the sentinel back to null (chapter is standalone).
      const arcId = values.arc_id ?? NO_ARC_VALUE;
      body.arc_id = arcId === NO_ARC_VALUE ? null : arcId;
      return createChapter(bookId, body);
    },
    onSuccess: () => {
      toast.success("Chapter created", {
        description: "Your new chapter is saved as a draft.",
      });
      queryClient.invalidateQueries({ queryKey: ["chapters", bookId] });
      onOpenChange(false);
    },
    onError: (err: unknown) => {
      const message =
        err instanceof ApiError
          ? err.code === 0
            ? "Backend not reachable. Make sure your Go backend is running on port 8080."
            : err.message
          : "Something went wrong. Please try again.";
      toast.error("Couldn't create chapter", { description: message });
    },
  });

  const onSubmit = (values: FormValues) => {
    mutation.mutate(values);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>New Chapter</DialogTitle>
          <DialogDescription>
            Add a new chapter to your book. It&apos;s saved as a draft by
            default — publish it when ready.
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
                      placeholder="e.g. The Lantern's Glow"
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
              name="summary"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Summary (optional)</FormLabel>
                  <FormControl>
                    <Textarea
                      placeholder="A short teaser of what happens."
                      rows={3}
                      {...field}
                    />
                  </FormControl>
                  <FormDescription>Max 1000 characters.</FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />

            <div className="grid grid-cols-2 gap-4">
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
                        placeholder="auto"
                        {...field}
                        value={field.value ?? ""}
                      />
                    </FormControl>
                    <FormDescription>Lower comes first.</FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="arc_id"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Story arc (optional)</FormLabel>
                    <Select
                      value={field.value ?? NO_ARC_VALUE}
                      onValueChange={field.onChange}
                    >
                      <FormControl>
                        <SelectTrigger className="w-full">
                          <SelectValue placeholder="No arc (standalone)" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        <SelectItem value={NO_ARC_VALUE}>
                          No arc (standalone)
                        </SelectItem>
                        {arcs.map((arc) => (
                          <SelectItem key={arc.id} value={arc.id}>
                            {arc.title}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormDescription>
                      {arcs.length === 0
                        ? "Create an arc first to group chapters."
                        : "Pick a story arc to group this chapter."}
                    </FormDescription>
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
                Create Chapter
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
