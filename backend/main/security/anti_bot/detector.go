// Package anti_bot — detector.go is the composite bot detector. It combines
// signals from ACW token presence/validity, CND challenge token presence,
// the cookie tracker (new-visitor detection) and the fingerprint behavioural
// sensor (mouse movements, keystroke timing, scroll events) into a single
// 0..1 risk score with machine-readable reasons and a human-readable verdict.
package anti_bot

import (
	"fmt"
	"net/http"
	"strings"
	"time"

	"github.com/writwhit/backend/main/config"
	"github.com/writwhit/backend/main/security/fingerprint"
)

// DetectionResult is the composite output of Detector.Check.
type DetectionResult struct {
	IsBot   bool
	Score   float64
	Reasons []string
	Verdict string // "human" | "suspicious" | "bot"
}

// Detector aggregates multiple bot-detection signals.
type Detector struct {
	acw     *ACWTokenValidator
	cnd     *CNDSecToken
	cookies *CookieTracker
	fp      *fingerprint.Detector
	enabled bool
	policy  *Policy
}

// NewDetector builds a Detector wired to the supplied signal sources. The
// policy is sourced from DefaultPolicy(); callers wanting to override should
// mutate the returned Detector's Policy field via SetPolicy.
func NewDetector(cfg *config.Config, acw *ACWTokenValidator, cnd *CNDSecToken, cookies *CookieTracker, fp *fingerprint.Detector) *Detector {
	return &Detector{
		acw:     acw,
		cnd:     cnd,
		cookies: cookies,
		fp:      fp,
		enabled: cfg.Security.EnableAntiBot,
		policy:  DefaultPolicy(),
	}
}

// SetPolicy overrides the default policy.
func (d *Detector) SetPolicy(p *Policy) {
	if p != nil {
		d.policy = p
	}
}

// Check runs all configured signals against the request and returns a
// composite DetectionResult. fp and sd are optional (nil disables the
// corresponding signal).
func (d *Detector) Check(r *http.Request, fp *fingerprint.Fingerprint, sd *fingerprint.SensorData) DetectionResult {
	if !d.enabled {
		return DetectionResult{Verdict: "human"}
	}
	var (
		score   float64
		reasons []string
	)

	// --- ACW token ---
	acwTok := r.Header.Get("X-ACW-TC")
	if acwTok == "" {
		if c, err := r.Cookie(d.acw.Name()); err == nil {
			acwTok = c.Value
		}
	}
	if acwTok == "" {
		score += 0.30
		reasons = append(reasons, "missing_acw_tc")
	} else if err := d.acw.Validate(acwTok, realIP(r), r.UserAgent(), 30*time.Minute); err != nil {
		score += 0.40
		reasons = append(reasons, "invalid_acw_tc")
	}

	// --- CND token ---
	cndTok := r.Header.Get("X-CND-SEC-TC")
	if cndTok == "" {
		if c, err := r.Cookie(d.cnd.Name()); err == nil {
			cndTok = c.Value
		}
	}
	if cndTok == "" {
		score += 0.20
		reasons = append(reasons, "missing_cnd_sec_tc")
	} else if err := d.cnd.Verify(cndTok, ""); err != nil {
		score += 0.30
		reasons = append(reasons, "invalid_cnd_sec_tc")
	}

	// --- Cookie tracker ---
	if d.cookies != nil && d.cookies.IsNewVisitor(r) {
		score += 0.20
		reasons = append(reasons, "new_visitor")
	}

	// --- Fingerprint sensor ---
	if sd != nil && d.fp != nil {
		s, rs := d.fp.Analyze(*sd)
		score += s * 0.5
		reasons = append(reasons, rs...)
	}

	if score > 1.0 {
		score = 1.0
	}

	verdict := "human"
	if d.fp != nil {
		verdict = d.fp.Classify(score)
	}

	return DetectionResult{
		IsBot:   score >= d.policy.BlockThreshold,
		Score:   score,
		Reasons: reasons,
		Verdict: verdict,
	}
}

// ShouldBlock returns true iff the result indicates the request should be
// rejected outright.
func (d *Detector) ShouldBlock(result DetectionResult) bool {
	if !d.enabled {
		return false
	}
	return result.Score >= d.policy.BlockThreshold
}

// IssueTokens mints ACW + CND tokens and the bot-tracking cookie, attaching
// them to the response. Callers should invoke this on first contact (e.g.
// immediately after a successful challenge) so subsequent requests pass
// Check().
func (d *Detector) IssueTokens(w http.ResponseWriter, r *http.Request, clientIP, ua string) error {
	acwTok, err := d.acw.Generate(r.Context(), clientIP, ua)
	if err != nil {
		return fmt.Errorf("acw generate: %w", err)
	}
	http.SetCookie(w, &http.Cookie{
		Name:     d.acw.Name(),
		Value:    acwTok,
		Path:     "/",
		MaxAge:   1800,
		HttpOnly: false, // allow client JS to echo on websocket handshake
		SameSite: http.SameSiteLaxMode,
	})

	cndTok, err := d.cnd.Issue("")
	if err != nil {
		return fmt.Errorf("cnd issue: %w", err)
	}
	http.SetCookie(w, &http.Cookie{
		Name:     d.cnd.Name(),
		Value:    cndTok,
		Path:     "/",
		MaxAge:   int(d.cnd.ttl.Seconds()),
		HttpOnly: true,
		SameSite: http.SameSiteLaxMode,
	})

	if d.cookies != nil {
		if _, err := d.cookies.Set(w, r); err != nil {
			return fmt.Errorf("cookie tracker: %w", err)
		}
	}
	return nil
}

// realIP extracts the client IP from r, honouring X-Forwarded-For and
// X-Real-IP headers when present (e.g. behind a reverse proxy).
func realIP(r *http.Request) string {
	if xff := r.Header.Get("X-Forwarded-For"); xff != "" {
		if i := strings.IndexByte(xff, ','); i >= 0 {
			return strings.TrimSpace(xff[:i])
		}
		return strings.TrimSpace(xff)
	}
	if xr := r.Header.Get("X-Real-IP"); xr != "" {
		return strings.TrimSpace(xr)
	}
	return r.RemoteAddr
}
