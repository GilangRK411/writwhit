import imageCompression from "browser-image-compression";

// ── Constants ────────────────────────────────────────────────────────────
const ALLOWED_MIME = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
] as const;

const SKIP_COMPRESSION_BELOW_BYTES = 256 * 1024;

export interface CompressOptions {
  maxSizeMB?: number;
  maxWidthOrHeight?: number;
  quality?: number;
  useWebWorker?: boolean;
}

const DEFAULTS: Required<CompressOptions> = {
  maxSizeMB: 2,
  maxWidthOrHeight: 1920,
  quality: 0.82,
  useWebWorker: true,
};

// ── Errors ───────────────────────────────────────────────────────────────
export class UnsupportedImageError extends Error {
  constructor(mime: string) {
    super(
      `Format gambar tidak didukung: ${mime || "unknown"}. ` +
        "Gunakan JPG, PNG, WebP, atau GIF."
    );
    this.name = "UnsupportedImageError";
  }
}

// ── Helpers ──────────────────────────────────────────────────────────────
export function isAllowedImageType(file: File): boolean {
  return (ALLOWED_MIME as readonly string[]).includes(file.type);
}

export function assertAllowedImageType(file: File): void {
  if (!isAllowedImageType(file)) {
    throw new UnsupportedImageError(file.type);
  }
}

// ── Path A: Compress only (preserve original MIME) ──────────────────────
export async function compressImage(
  file: File,
  options: CompressOptions = {}
): Promise<File> {
  assertAllowedImageType(file);

  if (file.type === "image/gif") return file;

  if (file.size <= SKIP_COMPRESSION_BELOW_BYTES) return file;

  const opts = { ...DEFAULTS, ...options };
  try {
    return await imageCompression(file, {
      maxSizeMB: opts.maxSizeMB,
      maxWidthOrHeight: opts.maxWidthOrHeight,
      useWebWorker: opts.useWebWorker,
      initialQuality: opts.quality,
      fileType: file.type,
    });
  } catch (err) {
    console.warn("[image-compress] compression failed, using original:", err);
    return file;
  }
}

// ── Path B: Compress + convert to WebP ──────────────────────────────────
export async function compressAndConvertToWebP(
  file: File,
  options: CompressOptions = {}
): Promise<File> {
  assertAllowedImageType(file);

  if (file.type === "image/gif") return file;

  const opts = { ...DEFAULTS, ...options };
  try {
    return await imageCompression(file, {
      maxSizeMB: opts.maxSizeMB,
      maxWidthOrHeight: opts.maxWidthOrHeight,
      useWebWorker: opts.useWebWorker,
      initialQuality: opts.quality,
      fileType: "image/webp",
    });
  } catch (err) {
    console.warn(
      "[image-compress] WebP conversion failed, using original:",
      err
    );
    return file;
  }
}

// ── Helper for image-crop-dialog (WebP path) ─────────────────────────────
export async function canvasToCompressedWebPFile(
  canvas: HTMLCanvasElement,
  options: { quality?: number } = {}
): Promise<File> {
  const quality = options.quality ?? DEFAULTS.quality;
  const blob = await new Promise<Blob | null>((resolve) => {
    canvas.toBlob(resolve, "image/webp", quality);
  });
  if (!blob) {
    throw new Error("Failed to encode canvas to WebP (canvas.toBlob returned null).");
  }
  return new File([blob], "image.webp", { type: "image/webp" });
}
