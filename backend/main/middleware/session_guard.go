// Package middleware — session_guard.go
// session-binding policy enforcement on authenticated requests.
//
// It must be installed AFTER RequireAuth so it can read the SessionID set
// from JWT claims. On every request it:
//
//  1. loads the session by id via session.Manager.GetByID;
//  2. runs policy.Validate against the current IP / user agent / fingerprint;
//  3. on validation failure revokes the session and returns 401;
//  4. if the session is near expiry (policy.ShouldRotate) refreshes it and
//     rewrites the cookie in a deferred handler so the response still goes out;
//  5. bumps LastAccessed via session.Manager.TouchByID.
//
// EnforceOrRefresh is the softer variant: minor mismatches (e.g. user-agent
// drift) trigger an automatic session refresh instead of an outright 401.
// Hard failures (expiry, idle timeout, absolute timeout) still 401 in both
// modes — they're not safely recoverable by refresh.
package middleware

import (
	"net/http"

	"github.com/gin-gonic/gin"
	"github.com/writwhit/backend/main/logger"
	"github.com/writwhit/backend/main/security/fingerprint"
	"github.com/writwhit/backend/main/security/session"
	"github.com/writwhit/backend/main/utils"
)

// SessionGuard enforces session-binding policies on authenticated requests.
// The policy is owned by the caller (typically the same *session.Policy
// instance used to construct the session.Manager) so middleware overrides
// apply uniformly. The fingerprint helpers may be nil when fingerprinting is
// disabled — the guard then validates against the user agent only.
type SessionGuard struct {
	mgr         *session.Manager
	policy      *session.Policy
	fpExtractor *fingerprint.Extractor
	fpValidator *fingerprint.Validator
}

// NewSessionGuard builds a SessionGuard. mgr and policy must be non-nil; the
// fingerprint helpers may be nil (the guard then falls back to the
// session-bound fingerprint on validation, effectively disabling the
// fingerprint drift check).
func NewSessionGuard(mgr *session.Manager, policy *session.Policy, fpExtractor *fingerprint.Extractor, fpValidator *fingerprint.Validator) *SessionGuard {
	return &SessionGuard{
		mgr:         mgr,
		policy:      policy,
		fpExtractor: fpExtractor,
		fpValidator: fpValidator,
	}
}

// Enforce returns a gin.HandlerFunc that runs session-binding policy checks
// on every authenticated request. It must be installed AFTER RequireAuth.
//
// On validation failure the session is revoked (so a stolen-session attempt
// is logged out) and the request is rejected with 401. Sessions close to
// expiry are rotated in a deferred handler so the response can still be
// written even if the refresh call fails.
func (g *SessionGuard) Enforce() gin.HandlerFunc {
	return g.run(false)
}

// EnforceOrRefresh returns a softer gin.HandlerFunc: minor policy mismatches
// (user agent / fingerprint drift) trigger an automatic session refresh
// rather than a rejection. Hard failures (expired session, idle timeout,
// absolute timeout) still 401.
func (g *SessionGuard) EnforceOrRefresh() gin.HandlerFunc {
	return g.run(true)
}

// run is the shared implementation for Enforce / EnforceOrRefresh. soft=true
// enables the auto-refresh-on-drift behaviour for 403-class failures.
func (g *SessionGuard) run(soft bool) gin.HandlerFunc {
	return func(c *gin.Context) {
		sid := SessionID(c)
		if sid == "" {
			// RequireAuth was not run or the token carried no session id.
			utils.Error(c, utils.ErrUnauthorized)
			c.Abort()
			return
		}
		ctx := c.Request.Context()
		sd, err := g.mgr.GetByID(ctx, sid)
		if err != nil {
			utils.Error(c, utils.ErrUnauthorized)
			c.Abort()
			return
		}

		// Compute current request signals for policy validation.
		ip := ClientIP(c)
		ua := c.Request.UserAgent()
		fp := g.currentFingerprint(c, sd)

		if verr := g.policy.Validate(sd, fp, ip, ua); verr != nil {
			if soft && isSoftFailure(verr) {
				// Auto-refresh: rotate the session so the client gets a fresh
				// binding matching the current request signals.
				logger.WithContext(ctx).Warn("session guard: soft policy failure, refreshing session",
					logger.RequestID(traceID(c)))
				refreshed, rerr := g.mgr.RefreshByID(c.Writer, ctx, sd.ID)
				if rerr != nil {
					utils.Error(c, utils.ErrUnauthorized)
					c.Abort()
					return
				}
				sd = refreshed
				// Fall through to rotation / touch / publish with the new session.
			} else {
				logger.WithContext(ctx).Warn("session guard: policy validation failed",
					logger.RequestID(traceID(c)))
				// Revoke the session — a mismatched session is presumed stolen.
				_ = g.mgr.RevokeByID(c.Writer, ctx, sd.ID)
				utils.Error(c, verr)
				c.Abort()
				return
			}
		}

		// Rotate near-expiry sessions in a defer so the response is still
		// sent even if the refresh errors. The cookie write happens via
		// c.Writer; if the response body is already committed the Set-Cookie
		// header may be silently dropped, but the session expiry in the store
		// is still extended — clients re-present the same (now-valid-again)
		// session id on the next request.
		if g.policy.ShouldRotate(sd) {
			defer func() {
				if _, rerr := g.mgr.RefreshByID(c.Writer, ctx, sd.ID); rerr != nil {
					logger.WithContext(ctx).Warn("session guard: rotation refresh failed",
						logger.RequestID(traceID(c)))
				}
			}()
		}

		// Bump LastAccessed (fire-and-forget; failure is non-fatal).
		_ = g.mgr.TouchByID(ctx, sd.ID)

		// Publish the validated session for downstream handlers.
		c.Set(ctxKeySessionData, sd)
		c.Next()
	}
}

// currentFingerprint returns the request fingerprint hash to compare against
// the session-bound value. When the extractor is unavailable (fingerprinting
// disabled) the bound fingerprint is returned unchanged so policy.Validate
// passes (assuming the original binding was correct).
func (g *SessionGuard) currentFingerprint(c *gin.Context, sd *session.SessionData) string {
	if g.fpExtractor == nil {
		return sd.Fingerprint
	}
	fp, err := g.fpExtractor.FromHeaders(c.Request.Header)
	if err != nil || fp == nil {
		return sd.Fingerprint
	}
	return fp.Hash
}

// isSoftFailure returns true for policy failures that EnforceOrRefresh is
// willing to downgrade (e.g. user agent / fingerprint mismatch). Hard
// failures (expiry, idle timeout, absolute timeout — all 401-class) always
// 401 in both modes.
func isSoftFailure(err error) bool {
	if ae, ok := utils.IsAppError(err); ok {
		return ae.Code == http.StatusForbidden
	}
	return false
}
