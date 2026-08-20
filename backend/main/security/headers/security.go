// Package headers — security.go provides a gin middleware that applies a
// baseline set of security response headers (CSP, X-Frame-Options,
// X-Content-Type-Options, Referrer-Policy, Permissions-Policy,
// Strict-Transport-Security, X-XSS-Protection). The defaults follow the
// OWASP recommended baseline; callers can override individual headers via
// the SetCSP / SetHSTS helpers.
package headers

import (
	"strconv"

	"github.com/gin-gonic/gin"
)

// SecurityHeaders is the bundle of HTTP security headers applied by the
// middleware. Field names match the corresponding HTTP header names where
// possible (e.g. XFrameOptions → X-Frame-Options).
type SecurityHeaders struct {
	CSP                  string
	XFrameOptions        string
	XContentTypeOptions string
	ReferrerPolicy       string
	PermissionsPolicy    string
	HSTSMaxAge           int
	HSTSIncludeSubdomains bool
	HSTSPreload          bool
	XXSSProtection       string
}

// DefaultSecurityHeaders returns the OWASP-baseline defaults.
func DefaultSecurityHeaders() *SecurityHeaders {
	return &SecurityHeaders{
		CSP:                  "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; object-src 'none'; frame-ancestors 'none'; base-uri 'self'",
		XFrameOptions:        "DENY",
		XContentTypeOptions: "nosniff",
		ReferrerPolicy:       "strict-origin-when-cross-origin",
		PermissionsPolicy:    "geolocation=(), microphone=(), camera=()",
		HSTSMaxAge:           31536000, // 1 year
		HSTSIncludeSubdomains: true,
		HSTSPreload:          true,
		XXSSProtection:       "0", // OWASP recommends disabling X-XSS-Protection in modern browsers
	}
}

// Apply returns a gin.HandlerFunc that sets every configured header on each
// response. Headers left blank (empty string) are skipped so callers can opt
// out by zeroing the corresponding field.
func (s *SecurityHeaders) Apply() gin.HandlerFunc {
	return func(c *gin.Context) {
		h := c.Writer.Header()
		if s.CSP != "" {
			h.Set("Content-Security-Policy", s.CSP)
		}
		if s.XFrameOptions != "" {
			h.Set("X-Frame-Options", s.XFrameOptions)
		}
		if s.XContentTypeOptions != "" {
			h.Set("X-Content-Type-Options", s.XContentTypeOptions)
		}
		if s.ReferrerPolicy != "" {
			h.Set("Referrer-Policy", s.ReferrerPolicy)
		}
		if s.PermissionsPolicy != "" {
			h.Set("Permissions-Policy", s.PermissionsPolicy)
		}
		if s.HSTSMaxAge > 0 {
			val := "max-age=" + strconv.Itoa(s.HSTSMaxAge)
			if s.HSTSIncludeSubdomains {
				val += "; includeSubDomains"
			}
			if s.HSTSPreload {
				val += "; preload"
			}
			h.Set("Strict-Transport-Security", val)
		}
		if s.XXSSProtection != "" {
			h.Set("X-XSS-Protection", s.XXSSProtection)
		}
		c.Next()
	}
}

// SetCSP overrides the Content-Security-Policy header value.
func (s *SecurityHeaders) SetCSP(csp string) { s.CSP = csp }

// SetHSTS overrides the Strict-Transport-Security header. Set maxAge to 0 to
// disable HSTS entirely.
func (s *SecurityHeaders) SetHSTS(maxAge int, includeSubdomains, preload bool) {
	s.HSTSMaxAge = maxAge
	s.HSTSIncludeSubdomains = includeSubdomains
	s.HSTSPreload = preload
}
