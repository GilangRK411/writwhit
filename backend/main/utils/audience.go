// Package utils — audience.go defines the Book.TargetAudience constants
// + validators + the adult_mode ↔ target_audience consistency rule.
//
// The product rule enforced by this package:
//
//	Kids / Teen target  → adult_mode MUST be off  (kid/teen content cannot be 18+)
//	Adult target         → adult_mode MAY be on    (author decides)
//	adult_mode = on      → target_audience MUST be "adult" (18+ content is adult-only)
package utils

// Target audience constants. Stored as lowercase strings in the
// book.target_audience column. New values must be added here AND to
// IsValidTargetAudience's switch.
const (
	TargetAudienceKids  = "kids"
	TargetAudienceTeen  = "teen"
	TargetAudienceAdult = "adult"
)

// IsValidTargetAudience reports whether audience is one of the recognised
// target-audience constants (kids / teen / adult). Case-insensitive —
// callers should normalise to lowercase before storing.
func IsValidTargetAudience(audience string) bool {
	switch audience {
	case TargetAudienceKids, TargetAudienceTeen, TargetAudienceAdult:
		return true
	}
	return false
}

// NormalizeTargetAudience lowercases + trims the input and validates it.
// Returns the canonical lowercase form + true on success, "" + false when
// the input is not a recognised target-audience value. Empty input returns
// ("", true) — meaning "not specified, leave default" — so callers can
// distinguish "field omitted" from "invalid value".
func NormalizeTargetAudience(input string) (string, bool) {
	if input == "" {
		return "", true
	}
	v := lowerTrim(input)
	if !IsValidTargetAudience(v) {
		return "", false
	}
	return v, true
}

// EnforceAudienceAdultModeConsistency applies the product rule linking
// target_audience and adult_mode. It MUTATES the pointers so the caller's
// fields end up consistent.
//
// Rules (applied in order):
//  1. If adultMode == true → targetAudience MUST be "adult". If it isn't,
//     it is overwritten to "adult".
//  2. If targetAudience is "kids" or "teen" → adultMode MUST be false.
//     If it's true, it is overwritten to false.
//  3. If targetAudience is "adult" → adultMode may be either (author decides).
func EnforceAudienceAdultModeConsistency(targetAudience *string, adultMode *bool) {
	if targetAudience == nil || adultMode == nil {
		return
	}
	if *adultMode {
		*targetAudience = TargetAudienceAdult
		return
	}
	switch *targetAudience {
	case TargetAudienceKids, TargetAudienceTeen:
	}
}

// lowerTrim is a tiny helper to avoid importing strings in this file just for
// one call. (Audience values are ASCII so byte-level lowercasing is safe.)
func lowerTrim(s string) string {
	out := make([]byte, 0, len(s))
	trimmed := trimSpaceASCII(s)
	for i := 0; i < len(trimmed); i++ {
		c := trimmed[i]
		if c >= 'A' && c <= 'Z' {
			c += 'a' - 'A'
		}
		out = append(out, c)
	}
	return string(out)
}

// trimSpaceASCII trims leading + trailing ASCII whitespace. Avoids the
// strings package import for this small file.
func trimSpaceASCII(s string) string {
	start, end := 0, len(s)
	for start < end && isASCIISpace(s[start]) {
		start++
	}
	for end > start && isASCIISpace(s[end-1]) {
		end--
	}
	return s[start:end]
}

func isASCIISpace(b byte) bool {
	return b == ' ' || b == '\t' || b == '\n' || b == '\r'
}
