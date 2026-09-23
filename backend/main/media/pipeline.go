// Package media — pipeline.go exposes Process, the single entry point that
// handlers call. It glues together Validate → Decode → Encode and owns the
// file-handle lifecycle (close after decode, even on error).
//
// The returned reader is a *bytes.Reader (in-memory, rewindable, no file
// handle held). ext is always "webp". The handler does NOT need to close
// anything — Process closes the multipart file internally before returning.
package media

import (
	"image"
	"io"
	"mime/multipart"

	"github.com/disintegration/imaging"
)

// Process is the full upload pipeline: validate (size + magic number +
// dimension) → decode (full pixel matrix, EXIF stripped by virtue of decode)
// → resize (auto-downscale to TargetDimension if larger) → encode (lossless
// VP8L WebP, static or animated).
func Process(fh *multipart.FileHeader) (reader io.Reader, ext string, err error) {
	v, err := Validate(fh)
	if err != nil {
		return nil, "", err
	}
	defer func() { _ = v.Close() }()

	d, err := Decode(v)
	if err != nil {
		return nil, "", err
	}
	resizeForOutput(d)
	r, extName, err := Encode(d, defaultEncodeOptions)
	if err != nil {
		return nil, "", err
	}
	return r, extName, nil
}

// ProcessWithOpts is the variant for callers that need non-default encoder
// settings (e.g. tests that want BestSpeed). Same lifecycle contract as Process.
func ProcessWithOpts(fh *multipart.FileHeader, opts EncodeOptions) (io.Reader, string, error) {
	v, err := Validate(fh)
	if err != nil {
		return nil, "", err
	}
	defer func() { _ = v.Close() }()

	d, err := Decode(v)
	if err != nil {
		return nil, "", err
	}

	resizeForOutput(d)

	r, extName, err := Encode(d, opts)
	if err != nil {
		return nil, "", err
	}
	return r, extName, nil
}

// resizeForOutput downscales the decoded image (or each animated frame) to
// fit within TargetDimension × TargetDimension, preserving aspect ratio.
func resizeForOutput(d *DecodedImage) {
	if d == nil {
		return
	}
	if d.IsAnimated() && d.Animated != nil {
		for i, fr := range d.Animated.Frames {
			d.Animated.Frames[i] = fitIfLarge(fr)
		}
		if len(d.Animated.Frames) > 0 {
			b := d.Animated.Frames[0].Bounds()
			d.Animated.Width = b.Dx()
			d.Animated.Height = b.Dy()
		}
		return
	}
	if d.Static != nil {
		d.Static = fitIfLarge(d.Static)
	}
}

// fitIfLarge returns img resized to TargetDimension if either side exceeds
// it; otherwise returns img unchanged.
func fitIfLarge(img image.Image) image.Image {
	if img == nil {
		return img
	}
	b := img.Bounds()
	if b.Dx() <= TargetDimension && b.Dy() <= TargetDimension {
		return img
	}
	return imaging.Fit(img, TargetDimension, TargetDimension, imaging.Lanczos)
}
