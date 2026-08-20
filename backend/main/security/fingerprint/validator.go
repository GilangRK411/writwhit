// Package fingerprint — validator.go validates a Fingerprint's structural
// integrity and computes a confidence score reflecting how many fields were
// populated by the client. Anti-bot middleware uses ConfidenceScore to
// decide whether to challenge the request; managers persisting fingerprints
// use Validate to reject obviously-corrupt or hostile submissions.
package fingerprint

import (
	"net/http"

	"github.com/writwhit/backend/main/utils"
)

// totalSurveyedFields is the number of distinct fingerprint signals
// ConfidenceScore inspects. Bumped whenever the Fingerprint struct gains a
// new field.
const totalSurveyedFields = 15

// Validator validates Fingerprint submissions.
type Validator struct {
	minFields int
}

// NewValidator builds a Validator requiring at least 6 populated fields.
func NewValidator() *Validator {
	return &Validator{minFields: 6}
}

// Validate checks that fp is well-formed: hash matches, screen dimensions are
// non-zero, color depth is sane, and at least minFields signals are populated.
// Returns a *utils.AppError on failure.
func (v *Validator) Validate(fp *Fingerprint) error {
	if fp == nil {
		return utils.ErrBadRequest
	}
	// Hash integrity check (only when the client supplied one).
	if fp.Hash != "" {
		if got := fp.ComputeHash(); got != fp.Hash {
			return utils.New(http.StatusBadRequest, "fingerprint hash mismatch")
		}
	}
	// Impossible-value checks.
	if fp.ScreenW == 0 || fp.ScreenH == 0 {
		return utils.New(http.StatusBadRequest, "invalid screen dimensions")
	}
	if fp.ColorDepth < 0 {
		return utils.New(http.StatusBadRequest, "invalid color depth")
	}
	// Minimum-population check.
	populated := v.countPopulated(fp)
	if populated < v.minFields {
		return utils.New(http.StatusBadRequest, "fingerprint missing required fields")
	}
	return nil
}

// ConfidenceScore returns the fraction (0..1) of fingerprint signals that the
// client populated. Higher is more trustworthy.
func (v *Validator) ConfidenceScore(fp *Fingerprint) float64 {
	if fp == nil {
		return 0
	}
	populated := v.countPopulated(fp)
	return float64(populated) / float64(totalSurveyedFields)
}

// countPopulated returns the number of non-zero signals in fp.
func (v *Validator) countPopulated(fp *Fingerprint) int {
	c := 0
	if fp.UA != "" {
		c++
	}
	if fp.UAHash != "" {
		c++
	}
	if fp.AcceptLanguage != "" {
		c++
	}
	if fp.Platform != "" {
		c++
	}
	if fp.Vendor != "" {
		c++
	}
	if len(fp.Languages) > 0 {
		c++
	}
	if fp.ScreenW != 0 {
		c++
	}
	if fp.ScreenH != 0 {
		c++
	}
	if fp.ColorDepth != 0 {
		c++
	}
	if fp.Timezone != "" {
		c++
	}
	if len(fp.Plugins) > 0 {
		c++
	}
	if fp.CanvasHash != "" {
		c++
	}
	if fp.WebGLHash != "" {
		c++
	}
	if fp.AudioHash != "" {
		c++
	}
	if len(fp.Fonts) > 0 {
		c++
	}
	return c
}
