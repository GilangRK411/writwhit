// Package fingerprint — browser.go provides the Extractor, which derives a
// Fingerprint from either HTTP headers (server-side best-effort) or a JSON
// payload submitted by the client (richer, includes canvas/webgl/audio
// hashes). The Merge helper lets callers combine the two.
package fingerprint

import (
        "crypto/sha256"
        "encoding/hex"
        "fmt"
        "net/http"
        "strings"
        "time"
)

// Extractor pulls fingerprint signals from headers or client JSON.
type Extractor struct{}

// NewExtractor builds an Extractor. The extractor is stateless; the
// constructor exists for symmetry with the rest of the package.
func NewExtractor() *Extractor {
        return &Extractor{}
}

// FromHeaders derives a best-effort Fingerprint from request headers. Only
// fields the server can observe are populated (UA, Accept-Language, platform
// hints from UA parsing).
func (e *Extractor) FromHeaders(headers http.Header) (*Fingerprint, error) {
        if headers == nil {
                return nil, fmt.Errorf("nil headers")
        }
        ua := headers.Get("User-Agent")
        al := headers.Get("Accept-Language")
        fp := &Fingerprint{
                UA:             ua,
                AcceptLanguage: al,
                Languages:       parseAcceptLanguages(al),
                Platform:       parsePlatform(ua),
                Vendor:         parseVendor(ua),
                CreatedAt:      time.Now().UTC(),
                LastSeen:       time.Now().UTC(),
        }
        fp.UAHash = hashUA(ua)
        fp.Hash = fp.ComputeHash()
        return fp, nil
}

// FromJSON parses a client-side fingerprint payload. Expected keys (all
// optional) match the Fingerprint struct: ua, ua_hash, accept_language,
// platform, vendor, languages, screen_w, screen_h, color_depth, timezone,
// plugins, canvas_hash, webgl_hash, audio_hash, fonts.
func (e *Extractor) FromJSON(body map[string]interface{}) (*Fingerprint, error) {
        if body == nil {
                return nil, fmt.Errorf("nil body")
        }
        fp := &Fingerprint{
                UA:             asString(body["ua"]),
                UAHash:         asString(body["ua_hash"]),
                AcceptLanguage: asString(body["accept_language"]),
                Platform:       asString(body["platform"]),
                Vendor:         asString(body["vendor"]),
                Languages:       asStringSlice(body["languages"]),
                Plugins:        asStringSlice(body["plugins"]),
                Fonts:          asStringSlice(body["fonts"]),
                Timezone:       asString(body["timezone"]),
                CanvasHash:     asString(body["canvas_hash"]),
                WebGLHash:      asString(body["webgl_hash"]),
                AudioHash:      asString(body["audio_hash"]),
                CreatedAt:      time.Now().UTC(),
                LastSeen:       time.Now().UTC(),
        }
        fp.ScreenW = asInt(body["screen_w"])
        fp.ScreenH = asInt(body["screen_h"])
        fp.ColorDepth = asInt(body["color_depth"])
        if fp.Hash == "" {
                fp.Hash = asString(body["hash"])
        }
        if fp.Hash == "" {
                fp.Hash = fp.ComputeHash()
        }
        return fp, nil
}

// Merge returns a new Fingerprint combining a and b. Non-zero values from b
// take precedence; slice fields are replaced (not concatenated) when b has a
// non-empty slice.
func (e *Extractor) Merge(a, b *Fingerprint) *Fingerprint {
        if a == nil {
                return b
        }
        if b == nil {
                return a
        }
        out := *a
        if b.UA != "" {
                out.UA = b.UA
        }
        if b.UAHash != "" {
                out.UAHash = b.UAHash
        }
        if b.AcceptLanguage != "" {
                out.AcceptLanguage = b.AcceptLanguage
        }
        if b.Platform != "" {
                out.Platform = b.Platform
        }
        if b.Vendor != "" {
                out.Vendor = b.Vendor
        }
        if len(b.Languages) > 0 {
                out.Languages = b.Languages
        }
        if b.ScreenW != 0 {
                out.ScreenW = b.ScreenW
        }
        if b.ScreenH != 0 {
                out.ScreenH = b.ScreenH
        }
        if b.ColorDepth != 0 {
                out.ColorDepth = b.ColorDepth
        }
        if b.Timezone != "" {
                out.Timezone = b.Timezone
        }
        if len(b.Plugins) > 0 {
                out.Plugins = b.Plugins
        }
        if b.CanvasHash != "" {
                out.CanvasHash = b.CanvasHash
        }
        if b.WebGLHash != "" {
                out.WebGLHash = b.WebGLHash
        }
        if b.AudioHash != "" {
                out.AudioHash = b.AudioHash
        }
        if len(b.Fonts) > 0 {
                out.Fonts = b.Fonts
        }
        out.LastSeen = time.Now().UTC()
        out.Hash = out.ComputeHash()
        return &out
}

// parseAcceptLanguages splits "en-US,en;q=0.9,fr;q=0.8" into ["en-US","en","fr"].
func parseAcceptLanguages(al string) []string {
        if al == "" {
                return nil
        }
        parts := strings.Split(al, ",")
        out := make([]string, 0, len(parts))
        for _, p := range parts {
                // Strip quality value if present.
                if i := strings.IndexByte(p, ';'); i >= 0 {
                        p = p[:i]
                }
                p = strings.TrimSpace(p)
                if p != "" {
                        out = append(out, p)
                }
        }
        return out
}

// parsePlatform makes a best-effort guess at the OS from UA. Returns "" if
// unknown.
func parsePlatform(ua string) string {
        ua = strings.ToLower(ua)
        switch {
        case strings.Contains(ua, "windows"):
                return "Windows"
        case strings.Contains(ua, "mac os"), strings.Contains(ua, "macintosh"):
                return "macOS"
        case strings.Contains(ua, "linux"):
                return "Linux"
        case strings.Contains(ua, "android"):
                return "Android"
        case strings.Contains(ua, "iphone"), strings.Contains(ua, "ipad"):
                return "iOS"
        }
        return ""
}

// parseVendor makes a best-effort guess at the browser vendor.
func parseVendor(ua string) string {
        ua = strings.ToLower(ua)
        switch {
        case strings.Contains(ua, "edg/"):
                return "Microsoft"
        case strings.Contains(ua, "opr/"), strings.Contains(ua, "opera"):
                return "Opera Software"
        case strings.Contains(ua, "chrome/"):
                return "Google"
        case strings.Contains(ua, "firefox/"):
                return "Mozilla"
        case strings.Contains(ua, "safari/"):
                return "Apple"
        }
        return ""
}

// hashUA returns a sha256 hex of ua prefixed with "ua:" (without importing
// utils to avoid an extra dependency cycle). Mirrors utils.HashString.
func hashUA(ua string) string {
        sum := sha256.Sum256([]byte("ua:" + ua))
        return hex.EncodeToString(sum[:])
}

// --- minimal type-coercion helpers for FromJSON ---

func asString(v interface{}) string {
        if v == nil {
                return ""
        }
        switch t := v.(type) {
        case string:
                return t
        case fmt.Stringer:
                return t.String()
        default:
                return fmt.Sprintf("%v", v)
        }
}

func asInt(v interface{}) int {
        switch t := v.(type) {
        case int:
                return t
        case int64:
                return int(t)
        case float64:
                return int(t)
        case float32:
                return int(t)
        }
        return 0
}

func asStringSlice(v interface{}) []string {
        if v == nil {
                return nil
        }
        if arr, ok := v.([]interface{}); ok {
                out := make([]string, 0, len(arr))
                for _, e := range arr {
                        out = append(out, asString(e))
                }
                return out
        }
        if arr, ok := v.([]string); ok {
                return arr
        }
        return nil
}
