// Package anti_bot implements bot-detection primitives used by the writwhit
// security middleware. acw_tc.go hosts the ACW token validator: an HMAC-
// signed token bound to (clientIP, user-agent, issue-time). Browsers receive
// the token on first contact and must echo it back on subsequent requests;
// mismatched IP/UA or stale tokens are flagged as suspicious.
package anti_bot

import (
        "context"
        "crypto/hmac"
        "crypto/sha256"
        "encoding/base64"
        "fmt"
        "net/http"
        "strconv"
        "strings"
        "time"

        "github.com/writwhit/backend/main/utils"
)

// ACWTokenValidator issues and validates ACW (anti-crawler) tokens.
type ACWTokenValidator struct {
        secret string
}

// NewACWTokenValidator builds a validator signing with secret.
func NewACWTokenValidator(secret string) *ACWTokenValidator {
        return &ACWTokenValidator{secret: secret}
}

// Generate issues a new ACW token bound to (clientIP, ua) at the current time.
// The token format is "<base64url(ts)>.<base64url(hmac)>". ctx is accepted for
// future cancellation hooks but currently unused.
func (v *ACWTokenValidator) Generate(ctx context.Context, clientIP, ua string) (string, error) {
        ts := time.Now().UTC().Unix()
        payload := v.payload(clientIP, ua, ts)
        mac := hmac.New(sha256.New, []byte(v.secret))
        mac.Write([]byte(payload))
        sig := mac.Sum(nil)
        return base64.RawURLEncoding.EncodeToString([]byte(strconv.FormatInt(ts, 10))) + "." +
                base64.RawURLEncoding.EncodeToString(sig), nil
}

// Validate verifies token against (clientIP, ua) and checks that it is no
// older than maxAge. Returns *utils.ErrUnauthorized on any failure.
func (v *ACWTokenValidator) Validate(token, clientIP, ua string, maxAge time.Duration) error {
        parts := strings.SplitN(token, ".", 2)
        if len(parts) != 2 {
                return utils.ErrUnauthorized
        }
        tsBytes, err := base64.RawURLEncoding.DecodeString(parts[0])
        if err != nil {
                return utils.Wrap(err, http.StatusUnauthorized, "malformed acw_tc timestamp")
        }
        ts, err := strconv.ParseInt(string(tsBytes), 10, 64)
        if err != nil {
                return utils.Wrap(err, http.StatusUnauthorized, "invalid acw_tc timestamp")
        }
        now := time.Now().UTC().Unix()
        if ts > now {
                return utils.New(http.StatusUnauthorized, "acw_tc from future")
        }
        if now-ts > int64(maxAge.Seconds()) {
                return utils.New(http.StatusUnauthorized, "acw_tc expired")
        }
        // Recompute MAC and compare in constant time.
        expectedMAC := v.computeMAC(clientIP, ua, ts)
        gotMAC, err := base64.RawURLEncoding.DecodeString(parts[1])
        if err != nil {
                return utils.Wrap(err, http.StatusUnauthorized, "malformed acw_tc signature")
        }
        if !hmac.Equal(expectedMAC, gotMAC) {
                return utils.ErrUnauthorized
        }
        return nil
}

// Name returns the canonical cookie / header name for ACW tokens.
func (v *ACWTokenValidator) Name() string { return "acw_tc" }

// payload returns the canonical HMAC input string.
func (v *ACWTokenValidator) payload(clientIP, ua string, ts int64) string {
        return fmt.Sprintf("%s|%s|%d", clientIP, ua, ts)
}

// computeMAC returns the HMAC-SHA256 of the payload.
func (v *ACWTokenValidator) computeMAC(clientIP, ua string, ts int64) []byte {
        mac := hmac.New(sha256.New, []byte(v.secret))
        mac.Write([]byte(v.payload(clientIP, ua, ts)))
        return mac.Sum(nil)
}
