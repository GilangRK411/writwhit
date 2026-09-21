// Package media — encode.go owns the final re-encode step that converts the
// decoded pixel matrix into the canonical OUTPUT format: lossless WebP (VP8L)
// via HugoSmits86/nativewebp.
//
// Why lossless:
//   - The frontend already performs lossy compression / resize before upload,
//     so server-side lossy would compound artifacts. Lossless preserves the
//     exact pixels the frontend produced.
//   - WebP lossless (VP8L) natively supports an alpha channel, so PNG with
//     transparency and animated GIFs with transparent regions are preserved.
//
// Two encode paths exist:
//
//   - Static  → nativewebp.Encode(w, img, &Options{...})   → single VP8L frame
//   - Animated → nativewebp.EncodeAll(w, &Animation{...}) → animated WebP
//     with per-frame durations and a configurable loop count.
//
// IMPORTANT side-effect: re-encoding from the decoded pixel matrix strips ALL
// embedded metadata (EXIF GPS, camera serial, owner name, XMP, ICC profile).
// The output WebP carries only pixels + (for animations) frame timing. This
// is a privacy win that requires no extra stripping code.
//
// UseExtendedFormat is left FALSE: we do not need the VP8X container because
// (a) we strip all metadata and (b) VP8L already supports alpha without it.
// This keeps the output as small as possible.
package media

import (
	"bytes"
	"fmt"
	"image"
	"io"

	"github.com/HugoSmits86/nativewebp"
	"github.com/disintegration/imaging"
)

// EncodeOptions exposes the (intentionally minimal) encoder knobs. The
// defaults are tuned for our use-case: best compression, no extended format.
//
// Callers normally do NOT need to override these — the package-level Process
// helper applies sensible defaults. The struct exists for tests and for
// future tuning without an API break.
type EncodeOptions struct {
	// CompressionLevel controls encoder effort. Higher = smaller files, more
	// CPU. Default BestCompression is fine for a write-once-read-many upload
	// pipeline; the encode cost is paid once at upload time.
	CompressionLevel nativewebp.CompressionLevel

	// UseExtendedFormat wraps the VP8L frame in a VP8X container. We leave
	// this false because we strip all metadata and VP8L supports alpha
	// without it. Exposed only for advanced callers.
	UseExtendedFormat bool

	// SharpenSigma is the sigma (strength) of the unsharp-mask sharpening
	// pass applied to the decoded pixel matrix BEFORE lossless WebP encode.
	// A value of 0 disables sharpening. The default (DefaultSharpenSigma =
	// 0.5) is a light pass that restores micro-contrast lost during the
	// frontend's resize/compress step without introducing visible halos.
	SharpenSigma float64
}

// DefaultSharpenSigma is the light sharpening strength applied by Process.
// 0.5 is a conservative value: visible but not aggressive.
const DefaultSharpenSigma = 0.5

// defaultEncodeOptions is applied by Process. BestCompression is chosen
// because the encode happens once per upload (amortised over many reads) and
// the byte savings reduce both storage cost and bandwidth on every subsequent image fetch.
var defaultEncodeOptions = EncodeOptions{
	CompressionLevel:  nativewebp.BestCompression,
	UseExtendedFormat: false,
	SharpenSigma:      DefaultSharpenSigma,
}

// Encode converts a DecodedImage into a lossless WebP byte stream. The
// returned reader is a *bytes.Reader over an in-memory buffer; the caller
// consumes it directly (the bytes survive until the reader is exhausted or
// GC'd).
//
// For animated inputs (DecodedImage.IsAnimated() == true) the output is an
// animated WebP with per-frame durations preserved from the source GIF. The
// loop count is mapped from the GIF LoopCount: 0 (GIF "loop forever") → 0
// (WebP "loop forever"); any other value is preserved as-is.
//
// The returned string is always "webp" — the canonical output extension,
// regardless of the input format.
func Encode(d *DecodedImage, opts EncodeOptions) (io.Reader, string, error) {
	if d == nil {
		return nil, "", fmt.Errorf("media: nil decoded image")
	}

	buf := &bytes.Buffer{}
	opt := &nativewebp.Options{
		UseExtendedFormat: opts.UseExtendedFormat,
		CompressionLevel:  opts.CompressionLevel,
	}

	if d.IsAnimated() {
		if err := encodeAnimated(buf, d.Animated, opt, opts.SharpenSigma); err != nil {
			return nil, "", fmt.Errorf("media: encode animated webp: %w", err)
		}
		return buf, "webp", nil
	}

	if d.Static == nil {
		return nil, "", fmt.Errorf("media: decoded image has neither static nor animated payload")
	}
	img := sharpen(d.Static, opts.SharpenSigma)
	if err := nativewebp.Encode(buf, img, opt); err != nil {
		return nil, "", fmt.Errorf("media: encode static webp: %w", err)
	}
	return buf, "webp", nil
}

// encodeAnimated writes an animated WebP using nativewebp.EncodeAll. The
// per-frame disposal is set to 0 (no disposal / keep) which matches the
// common GIF behaviour where each frame's bounds are the dirty region and
// the encoder composites them in order.
//
// Frame durations are converted from time.Duration (nanoseconds) to the
// millisecond uint that nativewebp expects.
func encodeAnimated(w io.Writer, seq *FrameSequence, opt *nativewebp.Options, sharpenSigma float64) error {
	if seq == nil || len(seq.Frames) == 0 {
		return fmt.Errorf("empty frame sequence")
	}
	if len(seq.Frames) != len(seq.Delays) {
		return fmt.Errorf("frames/delays length mismatch: %d vs %d", len(seq.Frames), len(seq.Delays))
	}

	images := make([]image.Image, 0, len(seq.Frames))
	durations := make([]uint, 0, len(seq.Frames))
	disposals := make([]uint, 0, len(seq.Frames))
	for i, fr := range seq.Frames {
		if fr == nil {
			continue
		}
		images = append(images, sharpen(fr, sharpenSigma))
		ms := seq.Delays[i] / 1_000_000
		if ms < 1 {
			ms = 1
		}
		durations = append(durations, uint(ms))
		disposals = append(disposals, 0)
	}
	if len(images) < 2 {
		return nativewebp.Encode(w, images[0], opt)
	}

	ani := &nativewebp.Animation{
		Images:          images,
		Durations:       durations,
		Disposals:       disposals,
		LoopCount:       uint16(safeLoopCount(seq.LoopCount)),
		BackgroundColor: 0x00000000,
	}
	return nativewebp.EncodeAll(w, ani, opt)
}

// sharpen applies an unsharp-mask sharpening pass via imaging.Sharpen when
// sigma > 0. A sigma of 0 (or negative) is a no-op — the input image is
// returned unchanged. This no-op path exists so callers can disable
// sharpening by setting EncodeOptions.SharpenSigma = 0 without paying any
// CPU cost.
func sharpen(img image.Image, sigma float64) image.Image {
	if sigma <= 0 || img == nil {
		return img
	}
	return imaging.Sharpen(img, sigma)
}

// safeLoopCount maps the GIF LoopCount semantics onto nativewebp's uint16
// LoopCount field. GIF: 0 = loop forever, -1 = play once, N = loop N times
// after first play. nativewebp: 0 = loop forever, N = loop N times.
//
// We map:
//   - 0  → 0  (loop forever, the common case for GIF animations)
//   - -1 → 0  (GIF "play once" is rare for user-uploaded stickers; we err on
//     the side of looping so an animation doesn't accidentally
//     freeze on its last frame in a viewer that doesn't honour the
//     once-only flag)
//   - N>0 → N (preserve explicit loop count)
func safeLoopCount(n int) uint16 {
	if n <= 0 {
		return 0
	}
	if n > 65535 {
		return 65535
	}
	return uint16(n)
}
