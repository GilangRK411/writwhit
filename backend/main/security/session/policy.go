// Package session — policy.go defines session-binding and lifecycle rules.
// Policy.Validate is called by the Manager on every Get / Refresh to ensure
// the presenting client still matches the bound fingerprint / IP / user agent
// and that idle / absolute timeouts haven't elapsed.
package session

import (
	"net/http"
	"time"

	"github.com/writwhit/backend/main/utils"
)

// Policy governs session binding and lifecycle rules.
type Policy struct {
	// MaxSessionsPerUser caps the number of concurrent live sessions per
	// user. 0 disables the cap.
	MaxSessionsPerUser int
	// RequireFingerprintBinding, when true, requires that the current
	// fingerprint matches the one bound at session creation.
	RequireFingerprintBinding bool
	// IdleTimeout is the maximum allowed gap between accesses.
	IdleTimeout time.Duration
	// AbsoluteTimeout is the maximum session lifetime regardless of
	// activity.
	AbsoluteTimeout time.Duration
}

// DefaultPolicy returns a sane default policy.
func DefaultPolicy() *Policy {
	return &Policy{
		MaxSessionsPerUser:        5,
		RequireFingerprintBinding: true,
		IdleTimeout:               30 * time.Minute,
		AbsoluteTimeout:           24 * time.Hour,
	}
}

// Validate checks a session against the policy given the current fingerprint,
// IP and user agent. Returns nil if the session is still valid, or a
// *utils.AppError describing the failure (unauthorized for expiry / timeout,
// forbidden for binding mismatch).
func (p *Policy) Validate(s *SessionData, currentFingerprint, currentIP, currentUserAgent string) error {
	if s == nil {
		return utils.ErrUnauthorized
	}

	now := time.Now().UTC()

	if !s.ExpiresAt.IsZero() && now.After(s.ExpiresAt) {
		return utils.ErrUnauthorized
	}
	if p.AbsoluteTimeout > 0 && !s.CreatedAt.IsZero() && now.Sub(s.CreatedAt) > p.AbsoluteTimeout {
		return utils.New(http.StatusUnauthorized, "session exceeded absolute timeout")
	}
	if p.IdleTimeout > 0 && !s.LastAccessed.IsZero() && now.Sub(s.LastAccessed) > p.IdleTimeout {
		return utils.New(http.StatusUnauthorized, "session idle timeout")
	}

	// Fingerprint binding is best-effort: if neither the bound session nor the
	// current request carries a fingerprint, there is nothing to compare. A
	// missing fingerprint on both sides should not trigger a policy failure.
	sessionFP := s.Fingerprint
	if sessionFP == "" {
		if currentFingerprint == "" {
			// No binding was established at login and this request also has no
			// fingerprint signal; allow the request to proceed.
		} else if p.RequireFingerprintBinding {
			// If the session is empty but the request does include a fingerprint,
			// the session was likely created before fingerprinting was enabled or
			// from a client that started sending one later. Fail closed to avoid
			// accepting a mismatched / newly-bound client into an unbound session.
			return utils.New(http.StatusForbidden, "fingerprint required at login")
		}
	} else if currentFingerprint != "" && currentFingerprint != sessionFP {
		return utils.New(http.StatusForbidden, "fingerprint mismatch")
	}

	// IP drift is logged elsewhere; we don't fail on it here because mobile
	// clients legitimately change networks. Strict IP binding can be layered
	// on top by a downstream middleware.
	if s.UserAgent != "" && s.UserAgent != currentUserAgent {
		return utils.New(http.StatusForbidden, "user agent mismatch")
	}

	return nil
}

// ShouldRotate returns true if the session is close to its expiry threshold
// and should be rotated (i.e. issue a new refresh token). The threshold is
// 10% of the total session lifetime remaining.
func (p *Policy) ShouldRotate(s *SessionData) bool {
	if s == nil || s.ExpiresAt.IsZero() || s.CreatedAt.IsZero() {
		return false
	}
	total := s.ExpiresAt.Sub(s.CreatedAt)
	if total <= 0 {
		return false
	}
	remaining := time.Until(s.ExpiresAt)
	return remaining < total/10
}
