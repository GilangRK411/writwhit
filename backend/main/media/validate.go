// Package media centralises the server-side image validation + re-encoding
// pipeline that runs BEFORE any user-uploaded image is forwarded to the
// storage layer (Cloudinary).
//
// Accepted input formats (after magic-number verification):
//   - image/jpeg  (.jpg / .jpeg)
//   - image/png   (.png)            — both 24-bit opaque and 32-bit alpha
//   - image/webp  (.webp)           — static or animated; re-encoded
//   - image/gif   (.gif)            — single-frame or animated
package media

import (
	"errors"
	"fmt"
	"io"
	"mime/multipart"

	"github.com/gabriel-vasile/mimetype"
)

// MaxImageSize is the maximum allowed upload size (10 MB), measured on the
// multipart FileHeader — checked BEFORE the file is opened, so oversize
// uploads are rejected without allocating a file handle.
const MaxImageSize = 10 * 1024 * 1024

// MaxDimension bounds the larger of width/height as a HARD REJECT (pixel bomb
// defense). Combined with MaxPixels it defeats decompression / pixel bombs: a
// 1 MB file that claims to be a 50 000 × 50 000 px image is rejected at the
// DecodeConfig step, before any full decode allocates gigabytes of pixel
// buffer.
const (
	MaxDimension = 8000
	MaxPixels    = 40_000_000
)

// TargetDimension is the resize target — images larger than this on either
// side are auto-resized (downscaled) in pipeline.go after decode, BEFORE the
// sharpen + WebP encode steps.
const TargetDimension = 2560

// sniffBytes is how many leading bytes are read for magic-number detection.
// mimetype needs at most 3072 bytes for its most exotic signatures; 512 is
// enough for every format in our accepted set, and keeps the read cheap.
const sniffBytes = 512

// acceptedInput is the closed set of MIME types this pipeline accepts as
// INPUT. The OUTPUT is always image/webp regardless of the input format.
//
// The map's value is the canonical short label used for log messages and
// decode dispatch — it is NOT the output extension.
var acceptedInput = map[string]string{
	"image/jpeg": "jpeg",
	"image/jpg":  "jpeg",
	"image/png":  "png",
	"image/webp": "webp",
	"image/gif":  "gif",
}

// explicitlyRejected exists only to make the rejection list readable in code
// review and in error messages. mimetype will report one of these strings for
// the corresponding file types; the validator rejects them with a clear,
// actionable message instead of the generic "unsupported" fallback.
var explicitlyRejected = map[string]string{
	"image/tiff":               "TIFF",
	"image/avif":               "AVIF",
	"image/svg+xml":            "SVG",
	"image/x-icon":             "ICO",
	"image/vnd.microsoft.icon": "ICO",
	"image/bmp":                "BMP",
	"image/heic":               "HEIC",
	"image/heif":               "HEIF",
}

// ErrUnsupportedImageType is returned when the sniffed magic number is a
// recognised image type but not in the acceptedInput set (e.g. TIFF, AVIF,
// SVG, ICO, BMP), or when it is not an image at all (e.g. EXE, DLL, PDF, ZIP
// disguised with an image extension).
var ErrUnsupportedImageType = errors.New("media: unsupported image type (accepted: JPEG, PNG, WebP, GIF)")

// ValidatedImage is the product of the Validate step. It carries a rewindable
// reader over the raw bytes plus the sniffed metadata that the decode step
// needs (the true MIME type and the image dimensions).
type ValidatedImage struct {
	// Reader is a rewindable reader over the FULL file content, positioned at
	// byte 0. The decoder reads from it; the pipeline never re-reads, so a
	// single forward pass is enough.
	Reader io.ReadSeeker

	// MIME is the MIME type determined by magic-number sniffing. It is NEVER
	// the value from the multipart Content-Type header, which can be forged
	// by the client.
	MIME string

	// Kind is the short canonical label ("jpeg" | "png" | "webp" | "gif")
	// derived from MIME. The decode step dispatches on this.
	Kind string

	// Size is the file size in bytes (== fh.Size).
	Size int64

	// Width and Height are the image dimensions, obtained from a lightweight
	// image.DecodeConfig pass that does NOT decode pixel data. They are used
	// for the pixel-bomb check (width*height ≤ MaxPixels).
	Width  int
	Height int
}

// Validate performs the cheap, byte-level validation passes that run BEFORE
// the expensive full decode:
//
//  1. Size check (≤ MaxImageSize).
//  2. Magic-number sniff via mimetype.DetectReader — determines the REAL file
//     type from the leading bytes, ignoring the client-supplied Content-Type.
//  3. Accept/reject decision against the closed acceptedInput set, with a
//     distinct error for the explicitly-rejected types (TIFF/AVIF/SVG/ICO/
//     BMP) so the caller gets an actionable message.
//  4. Dimension check via a format-specific DecodeConfig (cheap; no pixel
//     allocation) to defeat pixel-bomb / decompression-bomb attacks.
func Validate(fh *multipart.FileHeader) (*ValidatedImage, error) {
	if fh == nil {
		return nil, fmt.Errorf("media: nil file header")
	}
	if fh.Size > MaxImageSize {
		return nil, fmt.Errorf("media: file too large (%d bytes, max %d)", fh.Size, MaxImageSize)
	}

	f, err := fh.Open()
	if err != nil {
		return nil, fmt.Errorf("media: open uploaded file: %w", err)
	}

	head := make([]byte, sniffBytes)
	n, err := io.ReadFull(f, head)
	if err != nil && !errors.Is(err, io.EOF) && !errors.Is(err, io.ErrUnexpectedEOF) {
		_ = f.Close()
		return nil, fmt.Errorf("media: read sniff bytes: %w", err)
	}
	mt := mimetype.Detect(head[:n])

	if label, ok := explicitlyRejected[mt.String()]; ok {
		_ = f.Close()
		return nil, fmt.Errorf("media: %s images are not accepted; please upload JPEG, PNG, WebP, or GIF", label)
	}

	kind, ok := acceptedInput[mt.String()]
	if !ok {
		_ = f.Close()
		return nil, ErrUnsupportedImageType
	}

	if _, err := f.Seek(0, io.SeekStart); err != nil {
		_ = f.Close()
		return nil, fmt.Errorf("media: rewind after sniff: %w", err)
	}

	w, h, err := probeConfig(kind, f)
	if err != nil {
		_ = f.Close()
		return nil, fmt.Errorf("media: decode config: %w (file may be corrupt or a disguised non-image)", err)
	}
	if w <= 0 || h <= 0 {
		_ = f.Close()
		return nil, fmt.Errorf("media: invalid dimensions %dx%d", w, h)
	}
	if w > MaxDimension || h > MaxDimension {
		_ = f.Close()
		return nil, fmt.Errorf("media: dimension too large (%dx%d, max %d per side)", w, h, MaxDimension)
	}
	if int64(w)*int64(h) > MaxPixels {
		_ = f.Close()
		return nil, fmt.Errorf("media: pixel count too large (%dx%d, max %d pixels)", w, h, MaxPixels)
	}

	if _, err := f.Seek(0, io.SeekStart); err != nil {
		_ = f.Close()
		return nil, fmt.Errorf("media: rewind after dimension check: %w", err)
	}

	return &ValidatedImage{
		Reader: f,
		MIME:   mt.String(),
		Kind:   kind,
		Size:   fh.Size,
		Width:  w,
		Height: h,
	}, nil
}

// Close releases the underlying file handle owned by ValidatedImage. The
// pipeline calls this after the decode step is done with the raw bytes.
// Calling Close on an already-closed ValidatedImage is a no-op.
func (v *ValidatedImage) Close() error {
	if v == nil || v.Reader == nil {
		return nil
	}
	if c, ok := v.Reader.(interface{ Close() error }); ok {
		return c.Close()
	}
	return nil
}
