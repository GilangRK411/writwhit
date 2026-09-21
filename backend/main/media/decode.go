// Package media — decode.go owns the format-specific decode logic that turns
// validated raw bytes into an in-memory pixel representation ready for WebP
// re-encoding.
//
// Two decode paths exist:
//
//   - Static images (JPEG / PNG / single-frame GIF / static WebP) → a single
//     image.Image, encoded via nativewebp.Encode.
//   - Animated images (multi-frame GIF) → a FrameSequence (frames + per-frame
//     delays + loop count), encoded via nativewebp.EncodeAll as an animated
//     WebP.
//
// The dispatch is driven by ValidatedImage.Kind (from magic-number sniffing).
// Whether the input is animated is determined DURING the decode step (not
// during the cheap probe), so the probe stays cheap.
//
// Decoders used:
//
//   - JPEG  → stdlib image/jpeg (registered via blank import)
//   - PNG   → stdlib image/png  (registered via blank import)
//   - GIF   → stdlib image/gif  (gif.DecodeAll handles both static + animated)
//   - WebP  → nativewebp.Decode
//
// IMPORTANT: the decoders consume the reader. The pipeline calls
// ValidatedImage.Close() immediately after Decode returns, so the underlying
// multipart file handle is released even on decode failure.
package media

import (
	"fmt"
	"image"
	"image/gif"
	_ "image/jpeg"
	_ "image/png"
	"io"
	"time"

	"github.com/HugoSmits86/nativewebp"
)

// FrameSequence holds the decoded frames of an animated image plus the
// per-frame timing needed to re-encode it as an animated WebP.
type FrameSequence struct {
	// Frames are the decoded images, one per frame. Each frame's bounds are
	// within the rectangle (0,0)-(Width,Height) but may be smaller (GIF
	// frames can be sub-rectangles of the canvas).
	Frames []image.Image

	// Delays are the per-frame display durations. Always the same length as
	// Frames.
	Delays []time.Duration

	// LoopCount is the number of times the animation should loop AFTER the
	// first play. 0 = loop forever. -1 = play once (no repeat). The WebP
	// encoder uses 0 for "infinite" (matches GIF LoopCount==0 semantics in
	// our converter).
	LoopCount int

	// Width and Height are the canvas dimensions.
	Width  int
	Height int
}

// DecodedImage is the union returned by Decode. Exactly one of Static or
// Animated is non-nil.
type DecodedImage struct {
	Static   image.Image
	Animated *FrameSequence
}

// IsAnimated reports whether this is a multi-frame decode.
func (d *DecodedImage) IsAnimated() bool {
	return d != nil && d.Animated != nil && len(d.Animated.Frames) > 1
}

// Decode reads the validated image bytes and produces a DecodedImage ready for
// lossless WebP re-encoding. The reader is consumed; the caller should Close
// the ValidatedImage afterwards (the pipeline's Process helper does this).
//
// Returns:
//   - For static inputs: DecodedImage.Static is set.
//   - For animated inputs: DecodedImage.Animated is set with all frames.
//   - On any decode error: an error wrapping the cause. A polyglot that
//     passed the magic-number sniff but is not a real decodable image of
//     the claimed type fails here — this is the second layer of defence
//     against disguised payloads.
func Decode(v *ValidatedImage) (*DecodedImage, error) {
	if v == nil {
		return nil, fmt.Errorf("media: nil validated image")
	}

	switch v.Kind {
	case "jpeg", "png":
		return decodeStatic(v.Reader)
	case "webp":
		return decodeWebP(v.Reader)
	case "gif":
		return decodeGIF(v.Reader)
	default:
		return nil, fmt.Errorf("media: unknown kind %q", v.Kind)
	}
}

// decodeStatic decodes a single-frame image via the registered stdlib
// decoders (jpeg / png). The format is auto-discovered by image.Decode
// because both packages register themselves on init.
func decodeStatic(r io.Reader) (*DecodedImage, error) {
	img, _, err := image.Decode(r)
	if err != nil {
		return nil, fmt.Errorf("decode static: %w", err)
	}
	return &DecodedImage{Static: img}, nil
}

// decodeWebP decodes a WebP input. nativewebp.Decode returns the decoded
// image; animated WebP inputs return only the first frame via this API
// (acceptable for our pipeline — animated GIF is the canonical animation
// source in the app; animated WebP re-encoding preserves only the first
// frame).
func decodeWebP(r io.Reader) (*DecodedImage, error) {
	img, err := nativewebp.Decode(r)
	if err != nil {
		return nil, fmt.Errorf("decode webp: %w", err)
	}
	return &DecodedImage{Static: img}, nil
}

// decodeGIF decodes a GIF input. gif.DecodeAll handles both single-frame and
// multi-frame GIFs. For single-frame GIFs the static path is taken; for
// multi-frame GIFs every frame is extracted along with its delay so the
// encoder can produce an animated WebP.
//
// GIF frames are *image.Paletted and may be sub-rectangles of the logical
// canvas. The encoder handles each frame's bounds independently, so we pass
// them through unchanged.
func decodeGIF(r io.Reader) (*DecodedImage, error) {
	g, err := gif.DecodeAll(r)
	if err != nil {
		return nil, fmt.Errorf("decode gif: %w", err)
	}
	if len(g.Image) == 0 {
		return nil, fmt.Errorf("decode gif: no frames")
	}
	if len(g.Image) == 1 {
		if g.Image[0] == nil {
			return nil, fmt.Errorf("decode gif: nil first frame")
		}
		return &DecodedImage{Static: g.Image[0]}, nil
	}

	frames := make([]image.Image, 0, len(g.Image))
	delays := make([]time.Duration, 0, len(g.Image))
	for i, fr := range g.Image {
		if fr == nil {
			continue
		}
		frames = append(frames, fr)
		d := g.Delay[i]
		if d < 1 {
			d = 1
		}
		delays = append(delays, time.Duration(d)*10*time.Millisecond)
	}
	if len(frames) < 2 {
		return &DecodedImage{Static: frames[0]}, nil
	}

	w, h := 0, 0
	if g.Config.Width > 0 && g.Config.Height > 0 {
		w, h = g.Config.Width, g.Config.Height
	} else {
		b := g.Image[0].Bounds()
		w, h = b.Dx(), b.Dy()
	}

	return &DecodedImage{
		Animated: &FrameSequence{
			Frames:    frames,
			Delays:    delays,
			LoopCount: g.LoopCount,
			Width:     w,
			Height:    h,
		},
	}, nil
}

// probeConfig runs the cheap header-only DecodeConfig pass and returns
// (width, height, err). It does NOT allocate pixel buffers — its sole purpose
// is the pixel-bomb dimension check that runs before the full decode.
//
// The reader is left at EOF on return; the caller rewinds.
//
// For GIF, gif.DecodeConfig reads only the Logical Screen Descriptor + global
// color table, so it is cheap regardless of frame count. Animation is
// detected later, during the full decode in Decode.
func probeConfig(kind string, r io.Reader) (w, h int, err error) {
	switch kind {
	case "jpeg", "png":
		cfg, _, e := image.DecodeConfig(r)
		if e != nil {
			return 0, 0, e
		}
		return cfg.Width, cfg.Height, nil
	case "webp":
		cfg, e := nativewebp.DecodeConfig(r)
		if e != nil {
			return 0, 0, e
		}
		return cfg.Width, cfg.Height, nil
	case "gif":
		cfg, e := gif.DecodeConfig(r)
		if e != nil {
			return 0, 0, e
		}
		return cfg.Width, cfg.Height, nil
	default:
		return 0, 0, fmt.Errorf("probe: unknown kind %q", kind)
	}
}
