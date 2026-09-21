// Package media — pipeline.go exposes Process, the single entry point that
// handlers call. It glues together Validate → Decode → Encode and owns the
// file-handle lifecycle (close after decode, even on error).
//
// The returned reader is a *bytes.Reader (in-memory, rewindable, no file
// handle held). ext is always "webp". The handler does NOT need to close
// anything — Process closes the multipart file internally before returning.
package media

import (
	"fmt"
	"io"
	"mime/multipart"
)

// Process is the full upload pipeline: validate (size + magic number +
// dimension) → decode (full pixel matrix, EXIF stripped by virtue of decode)
// → encode (lossless VP8L WebP, static or animated).
//
// On success returns:
//   - reader: a rewindable *bytes.Reader over the WebP bytes, ready for
//     storage.Upload. Positioned at offset 0.
//   - ext: always "webp" — the canonical output extension. Pass this to
//     storage so the public ID / Content-Type hint is correct.
//   - err: non-nil on any failure; reader and ext are zero-value then.
//
// The multipart file handle opened inside Process is ALWAYS closed before
// return (success or failure), so the caller does not need to manage it.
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

	r, extName, err := Encode(d, defaultEncodeOptions)
	if err != nil {
		return nil, "", err
	}
	return r, extName, nil
}

// ProcessWithOpts is the variant for callers that need non-default encoder
// settings (e.g. tests that want BestSpeed). Same lifecycle contract as
// Process.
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

	r, extName, err := Encode(d, opts)
	if err != nil {
		return nil, "", err
	}
	return r, extName, nil
}

// Describe returns a short human-readable description of an input that
// Process would accept, suitable for embedding in error messages or for
// surfaced in the API's documentation endpoint. Not on the hot path.
func Describe(fh *multipart.FileHeader) string {
	if fh == nil {
		return "<nil>"
	}
	return fmt.Sprintf("%s (%d bytes, content-type=%s)", fh.Filename, fh.Size, fh.Header.Get("Content-Type"))
}
