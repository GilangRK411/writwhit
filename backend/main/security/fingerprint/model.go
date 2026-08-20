// Package fingerprint defines the browser-fingerprint data model and helpers
// used by the anti-bot / risk subsystems. A Fingerprint bundles
// client-derived signals (UA, screen geometry, canvas hash, audio hash,
// fonts, plugins, ...) into a canonical struct that can be hashed for stable
// comparison and diffed for anomaly detection.
//
// model.go hosts the Fingerprint struct plus its ComputeHash / Diff helpers.
package fingerprint

import (
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"sort"
	"strings"
	"time"
)

// Fingerprint is the canonical browser-fingerprint record.
type Fingerprint struct {
	ID             string
	Hash           string
	UserID         string
	UA             string
	UAHash         string
	AcceptLanguage string
	Platform       string
	Vendor         string
	Languages       []string
	ScreenW        int
	ScreenH        int
	ColorDepth     int
	Timezone       string
	Plugins        []string
	CanvasHash     string
	WebGLHash      string
	AudioHash      string
	Fonts          []string
	CreatedAt      time.Time
	LastSeen       time.Time
}

// FingerprintDiff is a field-by-field change report produced by Diff.
type FingerprintDiff struct {
	UA             bool
	UAHash         bool
	AcceptLanguage bool
	Platform       bool
	Vendor         bool
	Languages       bool
	ScreenW        bool
	ScreenH        bool
	ColorDepth     bool
	Timezone       bool
	Plugins        bool
	CanvasHash     bool
	WebGLHash      bool
	AudioHash      bool
	Fonts          bool
	Any            bool
}

// canonical returns a stable string representation of f. Slice fields are
// sorted so reordering does not affect the hash.
func (f *Fingerprint) canonical() string {
	var b strings.Builder
	fmt.Fprintf(&b, "ua=%s|ua_hash=%s|al=%s|platform=%s|vendor=%s|",
		f.UA, f.UAHash, f.AcceptLanguage, f.Platform, f.Vendor)
	fmt.Fprintf(&b, "langs=%s|", joinSorted(f.Languages))
	fmt.Fprintf(&b, "screen=%dx%dx%d|", f.ScreenW, f.ScreenH, f.ColorDepth)
	fmt.Fprintf(&b, "tz=%s|", f.Timezone)
	fmt.Fprintf(&b, "plugins=%s|", joinSorted(f.Plugins))
	fmt.Fprintf(&b, "canvas=%s|webgl=%s|audio=%s|", f.CanvasHash, f.WebGLHash, f.AudioHash)
	fmt.Fprintf(&b, "fonts=%s", joinSorted(f.Fonts))
	return b.String()
}

// ComputeHash returns the sha256 hex digest of f.canonical(). If f.Hash is
// empty the result is also written back to f.Hash so callers can persist it.
func (f *Fingerprint) ComputeHash() string {
	h := f.canonical()
	sum := sha256.Sum256([]byte(h))
	out := hex.EncodeToString(sum[:])
	if f.Hash == "" {
		f.Hash = out
	}
	return out
}

// Diff compares f against other and returns a field-by-field change report.
// Slice fields are compared as sorted sets so reordering doesn't count as a
// change.
func (f *Fingerprint) Diff(other *Fingerprint) FingerprintDiff {
	d := FingerprintDiff{}
	if f == nil || other == nil {
		d.Any = true
		return d
	}
	d.UA = f.UA != other.UA
	d.UAHash = f.UAHash != other.UAHash
	d.AcceptLanguage = f.AcceptLanguage != other.AcceptLanguage
	d.Platform = f.Platform != other.Platform
	d.Vendor = f.Vendor != other.Vendor
	d.Languages = !sliceEqSorted(f.Languages, other.Languages)
	d.ScreenW = f.ScreenW != other.ScreenW
	d.ScreenH = f.ScreenH != other.ScreenH
	d.ColorDepth = f.ColorDepth != other.ColorDepth
	d.Timezone = f.Timezone != other.Timezone
	d.Plugins = !sliceEqSorted(f.Plugins, other.Plugins)
	d.CanvasHash = f.CanvasHash != other.CanvasHash
	d.WebGLHash = f.WebGLHash != other.WebGLHash
	d.AudioHash = f.AudioHash != other.AudioHash
	d.Fonts = !sliceEqSorted(f.Fonts, other.Fonts)
	d.Any = d.UA || d.UAHash || d.AcceptLanguage || d.Platform || d.Vendor ||
		d.Languages || d.ScreenW || d.ScreenH || d.ColorDepth || d.Timezone ||
		d.Plugins || d.CanvasHash || d.WebGLHash || d.AudioHash || d.Fonts
	return d
}

// MarshalJSON includes the computed hash so clients receiving a fingerprint
// over the wire can verify integrity.
func (f *Fingerprint) MarshalJSON() ([]byte, error) {
	type alias Fingerprint
	a := (*alias)(f)
	if a.Hash == "" {
		a.Hash = f.ComputeHash()
	}
	return json.Marshal(a)
}

// joinSorted joins ss with ',' after sorting a copy. Empty input yields "".
func joinSorted(ss []string) string {
	if len(ss) == 0 {
		return ""
	}
	cp := make([]string, len(ss))
	copy(cp, ss)
	sort.Strings(cp)
	return strings.Join(cp, ",")
}

// sliceEqSorted compares two string slices as sorted sets.
func sliceEqSorted(a, b []string) bool {
	if len(a) != len(b) {
		return false
	}
	ac := make([]string, len(a))
	copy(ac, a)
	bc := make([]string, len(b))
	copy(bc, b)
	sort.Strings(ac)
	sort.Strings(bc)
	for i := range ac {
		if ac[i] != bc[i] {
			return false
		}
	}
	return true
}
