"use client";

import { useState, useCallback, useRef, useEffect } from "react";
import Cropper, { type Area } from "react-easy-crop";
import { ZoomIn, ZoomOut, RotateCcw, Check, Loader2 } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";

interface ImageCropDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  file: File | null;
  onCropComplete: (result: { file: File; previewUrl: string }) => void;
  size?: number;
  title?: string;
  description?: string;
}

export function ImageCropDialog({
  open,
  onOpenChange,
  file,
  onCropComplete,
  size = 256,
  title = "Crop Photo",
  description = "Drag to reposition. Use the slider to zoom.",
}: ImageCropDialogProps) {
  const [imageSrc, setImageSrc] = useState<string | null>(null);
  const [crop, setCrop] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const [croppedAreaPixels, setCroppedAreaPixels] = useState<Area | null>(null);
  const [processing, setProcessing] = useState(false);
  const revokeRef = useRef<string | null>(null);

  // Load image source when file changes
  useEffect(() => {
    if (!file || !open) {
      setImageSrc(null);
      setCrop({ x: 0, y: 0 });
      setZoom(1);
      setCroppedAreaPixels(null);
      return;
    }
    const url = URL.createObjectURL(file);
    setImageSrc(url);
    return () => {
      URL.revokeObjectURL(url);
    };
  }, [file, open]);

  const onCropCompleteInternal = useCallback((_: Area, pixels: Area) => {
    setCroppedAreaPixels(pixels);
  }, []);

  async function handleConfirm() {
    if (!imageSrc || !croppedAreaPixels) return;
    setProcessing(true);
    try {
      const image = await loadImage(imageSrc);
      const canvas = document.createElement("canvas");
      canvas.width = size;
      canvas.height = size;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("Canvas context unavailable");

      // Draw the cropped region onto the square canvas
      ctx.drawImage(
        image,
        croppedAreaPixels.x,
        croppedAreaPixels.y,
        croppedAreaPixels.width,
        croppedAreaPixels.height,
        0,
        0,
        size,
        size
      );

      // Convert to WebP blob
      const blob = await new Promise<Blob | null>((resolve) => {
        canvas.toBlob(resolve, "image/webp", 0.9);
      });
      if (!blob) throw new Error("Failed to create WebP blob");

      // Revoke previous preview URL if any
      if (revokeRef.current) URL.revokeObjectURL(revokeRef.current);
      const previewUrl = URL.createObjectURL(blob);
      revokeRef.current = previewUrl;

      const webpFile = new File([blob], "character-photo.webp", {
        type: "image/webp",
      });

      onCropComplete({ file: webpFile, previewUrl });
      onOpenChange(false);
    } catch (err) {
      console.error("[crop] failed:", err);
    } finally {
      setProcessing(false);
    }
  }

  function handleReset() {
    setCrop({ x: 0, y: 0 });
    setZoom(1);
  }

  return (
    <Dialog open={open} onOpenChange={(o) => !processing && onOpenChange(o)}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>

        {/* Crop area */}
        <div className="relative w-full aspect-square rounded-lg overflow-hidden bg-zinc-900">
          {imageSrc ? (
          <Cropper
            image={imageSrc}
            crop={crop}
            zoom={zoom}
            aspect={1}
            cropShape="round"
            showGrid={false}
            onCropChange={setCrop}
            onZoomChange={setZoom}
            onCropComplete={onCropCompleteInternal}
            restrictPosition={false}
            style={{
              containerStyle: { width: "100%", height: "100%" },
              mediaStyle: { objectFit: "cover" },
            }}
          />
          ) : (
            <div className="flex items-center justify-center h-full text-zinc-500 text-sm">
              <Loader2 className="h-5 w-5 animate-spin" />
            </div>
          )}
        </div>

        {/* Zoom control */}
        <div className="flex items-center gap-3 px-1">
          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(1, z - 0.1))}
            disabled={processing || zoom <= 1}
            className="shrink-0 flex items-center justify-center h-8 w-8 rounded-md text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
            aria-label="Zoom out"
          >
            <ZoomOut className="h-4 w-4" />
          </button>
          <Slider
            value={[zoom]}
            min={1}
            max={3}
            step={0.05}
            onValueChange={(v) => setZoom(v[0])}
            disabled={processing}
            className="flex-1"
            aria-label="Zoom"
          />
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(3, z + 0.1))}
            disabled={processing || zoom >= 3}
            className="shrink-0 flex items-center justify-center h-8 w-8 rounded-md text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
            aria-label="Zoom in"
          >
            <ZoomIn className="h-4 w-4" />
          </button>
          <span className="shrink-0 text-xs text-zinc-400 tabular-nums w-10 text-right">
            {zoom.toFixed(1)}x
          </span>
          <button
            type="button"
            onClick={handleReset}
            disabled={processing}
            className="shrink-0 flex items-center justify-center h-8 w-8 rounded-md text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
            aria-label="Reset position"
            title="Reset"
          >
            <RotateCcw className="h-4 w-4" />
          </button>
        </div>

        <DialogFooter className="gap-2">
          <Button
            variant="ghost"
            onClick={() => onOpenChange(false)}
            disabled={processing}
          >
            Cancel
          </Button>
          <Button
            className="bg-orange-500 hover:bg-orange-600 text-white gap-1.5"
            onClick={handleConfirm}
            disabled={processing || !croppedAreaPixels}
          >
            {processing ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Check className="h-4 w-4" />
            )}
            Apply
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ─── Helpers ────────────────────────────────────────────────────────────
function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = (e) => reject(e);
    img.src = src;
  });
}
