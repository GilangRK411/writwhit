"use client";

import { useState, useEffect } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Label } from "@/components/ui/label";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Trash2, Loader2, ArrowRight } from "lucide-react";
import { toast } from "sonner";
import { useQueryClient, useQuery } from "@tanstack/react-query";
import { updateChapter } from "@/lib/api/chapter";
import { listArcsByBook } from "@/lib/api/arcs";
import { useAuthStore } from "@/stores/auth-store";
import { ApiError, type ArcResponse, type ChapterResponse } from "@/types/api";

/**
 * Sentinel value used in the radio group for "Remove from arc" option.
 * The Go backend interprets `arc_id: ""` as "remove from arc" (empty string
 * clears the arc_id field on the chapter).
 */
const REMOVE_FROM_ARC = "__remove__";

interface MoveChapterDialogProps {
  bookId: string;
  chapter: ChapterResponse | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/**
 * Dialog to move a chapter to a different arc (or remove it from any arc).
 *
 * Uses PATCH /chapters/:id with body `{ arc_id: "uuid-arc-target" }` for
 * moving between arcs, and `{ arc_id: "" }` (empty string) as the signal
 * to remove the chapter from its arc.
 *
 * The dialog lists all arcs in the book as radio options + a "Remove from
 * arc" option at the bottom. The current arc_id is pre-selected.
 */
export function MoveChapterDialog({
  bookId,
  chapter,
  open,
  onOpenChange,
}: MoveChapterDialogProps) {
  const [selectedArc, setSelectedArc] = useState<string>("");
  const [submitting, setSubmitting] = useState(false);
  const queryClient = useQueryClient();
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);

  // Fetch arcs for this book — dedupes with the parent ChapterList query.
  const { data: arcs } = useQuery({
    queryKey: ["arcs", bookId],
    queryFn: () => listArcsByBook(bookId),
    enabled: open && isAuthenticated,
    retry: 1,
    throwOnError: false,
  });

  // Reset selection when dialog opens / chapter changes.
  useEffect(() => {
    if (open && chapter) {
      setSelectedArc(chapter.arc_id || REMOVE_FROM_ARC);
    }
  }, [open, chapter]);

  if (!chapter) return null;

  const sortedArcs = (arcs ?? [])
    .slice()
    .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));

  const currentArcId = chapter.arc_id || "";
  const currentArc = sortedArcs.find((a) => a.id === currentArcId);
  const hasCurrentArc = Boolean(currentArc);

  async function handleSubmit() {
    if (!chapter) return;
    setSubmitting(true);
    try {
      // Translate the sentinel back to the empty string the backend expects.
      const targetArcId =
        selectedArc === REMOVE_FROM_ARC ? "" : selectedArc;
      await updateChapter(chapter.id, { arc_id: targetArcId });
      // Invalidate both chapters + arcs (arc.chapter_count may change).
      await queryClient.invalidateQueries({ queryKey: ["chapters", bookId] });
      await queryClient.invalidateQueries({ queryKey: ["arcs", bookId] });
      toast.success("Chapter moved successfully");
      onOpenChange(false);
    } catch (err) {
      const message =
        err instanceof ApiError
          ? err.code === 0
            ? "Backend not reachable. Make sure your Go backend is running."
            : err.message
          : "Failed to move chapter. Please try again.";
      toast.error(message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Move chapter</DialogTitle>
          <DialogDescription>
            Move <strong>&ldquo;{chapter.title}&rdquo;&rdquo;</strong> to a
            different story arc, or remove it from any arc. Standalone chapters
            appear in the &ldquo;Without Arc&rdquo; section.
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-col gap-3 py-2">
          {/* Current status indicator */}
          <div className="flex items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400 px-1">
            <span>Currently:</span>
            {hasCurrentArc ? (
              <Badge
                variant="secondary"
                className="font-normal"
                style={
                  currentArc?.color
                    ? { backgroundColor: `${currentArc.color}20`, color: currentArc.color }
                    : undefined
                }
              >
                <span
                  className="h-2 w-2 rounded-full mr-1"
                  style={{ backgroundColor: currentArc?.color || "#ea580c" }}
                />
                {currentArc?.title || "Unknown arc"}
              </Badge>
            ) : (
              <Badge variant="secondary" className="font-normal">
                Standalone (no arc)
              </Badge>
            )}
          </div>

          {sortedArcs.length === 0 ? (
            <div className="rounded-lg border border-dashed border-zinc-200 dark:border-zinc-800 p-6 text-center">
              <p className="text-sm text-zinc-500 dark:text-zinc-400">
                This book doesn&apos;t have any arcs yet.
              </p>
              <p className="text-xs text-zinc-400 dark:text-zinc-500 mt-1">
                Create an arc first, then move chapters into it.
              </p>
            </div>
          ) : (
            <RadioGroup
              value={selectedArc}
              onValueChange={setSelectedArc}
              className="flex flex-col gap-1"
            >
              {/* Arc options */}
              <ScrollArea className="max-h-64">
                <div className="flex flex-col gap-1 pr-2">
                  {sortedArcs.map((arc) => {
                    const isSelected = selectedArc === arc.id;
                    const isCurrent = arc.id === currentArcId;
                    return (
                      <Label
                        key={arc.id}
                        htmlFor={`arc-${arc.id}`}
                        className={`flex items-center gap-3 p-3 rounded-lg border cursor-pointer transition-colors ${
                          isSelected
                            ? "border-orange-300 bg-orange-50 dark:border-orange-500/50 dark:bg-orange-500/10"
                            : "border-zinc-200 dark:border-zinc-800 hover:bg-zinc-50 dark:hover:bg-zinc-900"
                        }`}
                      >
                        <RadioGroupItem
                          value={arc.id}
                          id={`arc-${arc.id}`}
                          className="data-[state=checked]:border-orange-500 data-[state=checked]:text-orange-500"
                        />
                        <span
                          className="h-3 w-3 rounded-full shrink-0 ring-2 ring-zinc-100 dark:ring-zinc-800"
                          style={{ backgroundColor: arc.color || "#ea580c" }}
                          aria-hidden
                        />
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="font-medium text-zinc-900 dark:text-zinc-100 line-clamp-1">
                              {arc.title}
                            </span>
                            {isCurrent && (
                              <Badge
                                variant="secondary"
                                className="text-[10px] h-5 bg-zinc-100 dark:bg-zinc-800"
                              >
                                Current
                              </Badge>
                            )}
                          </div>
                          {arc.description && (
                            <p className="text-xs text-zinc-500 dark:text-zinc-400 line-clamp-1 mt-0.5">
                              {arc.description}
                            </p>
                          )}
                        </div>
                      </Label>
                    );
                  })}

                  {/* Remove from arc option — only show if chapter is currently in an arc */}
                  {hasCurrentArc && (
                    <Label
                      htmlFor="arc-remove"
                      className={`flex items-center gap-3 p-3 rounded-lg border cursor-pointer transition-colors mt-2 ${
                        selectedArc === REMOVE_FROM_ARC
                          ? "border-rose-300 bg-rose-50 dark:border-rose-500/50 dark:bg-rose-500/10"
                          : "border-zinc-200 dark:border-zinc-800 hover:bg-zinc-50 dark:hover:bg-zinc-900"
                      }`}
                    >
                      <RadioGroupItem
                        value={REMOVE_FROM_ARC}
                        id="arc-remove"
                        className="data-[state=checked]:border-rose-500 data-[state=checked]:text-rose-500"
                      />
                      <Trash2 className="h-4 w-4 text-rose-500 shrink-0" />
                      <div className="flex-1">
                        <span className="font-medium text-zinc-900 dark:text-zinc-100">
                          Remove from arc
                        </span>
                        <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                          Chapter becomes standalone (appears in &ldquo;Without Arc&rdquo;).
                        </p>
                      </div>
                    </Label>
                  )}
                </div>
              </ScrollArea>
            </RadioGroup>
          )}
        </div>

        <DialogFooter className="gap-2">
          <Button
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={submitting}
          >
            Cancel
          </Button>
          <Button
            onClick={handleSubmit}
            disabled={submitting || sortedArcs.length === 0}
            className="bg-orange-500 hover:bg-orange-600 text-white"
          >
            {submitting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Moving...
              </>
            ) : (
              <>
                <ArrowRight className="h-4 w-4" />
                Move chapter
              </>
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
