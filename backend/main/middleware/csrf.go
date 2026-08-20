// Package middleware — csrf.go implements double-submit CSRF protection.
//
// A token is issued to the client as BOTH a cookie and a JSON response body.
// On unsafe requests (POST/PUT/PATCH/DELETE) the client must echo the same
// token back via the X-CSRF-Token header. Protect() validates the header
// against the cookie using a constant-time comparison to defeat timing
// attacks, and re-verifies the token's HMAC signature to prevent an attacker
// who can inject a cookie via a vulnerable subdomain from forging a matching
// header value.
//
// The token has the form `nonce.signature` where:
//
//   - nonce  is a 32-byte crypto/rand value, base64url-encoded;
//   - signature is HMAC-SHA256(secret, nonce), base64url-encoded.
//
// The cookie is set non-httpOnly so client-side JS can read it (it must, to
// copy the value into the X-CSRF-Token header on mutations). SameSite/Secure
// follow cfg.Session so the cookie is sent on credentialed requests. The HMAC
// secret is cfg.JWT.Secret — CSRF tokens carry no secret state, so reusing
// the JWT secret avoids adding a new config knob.
package middleware

import (
        "crypto/hmac"
        "crypto/rand"
        "crypto/sha256"
        "crypto/subtle"
        "encoding/base64"
        "net/http"
        "strings"
        "time"

        "github.com/gin-gonic/gin"
        "github.com/writwhit/backend/main/config"
        "github.com/writwhit/backend/main/security/session"
        "github.com/writwhit/backend/main/utils"
)

const (
        // csrfHeader is the request/response header name for the CSRF token.
        csrfHeader = "X-CSRF-Token"
        // csrfCookie is the cookie name carrying the double-submit token.
        csrfCookie = "writwhit_csrf"
        // csrfTokenTTL bounds how long an issued token remains valid. The cookie
        // MaxAge mirrors this so clients see the token expire uniformly.
        csrfTokenTTL = 24 * time.Hour
)

// CSRFMiddleware issues and validates double-submit CSRF tokens. The exempt
// list is consulted on every unsafe request so callers can register webhook
// receivers or other paths that authenticate via signed payloads rather than
// cookies.
type CSRFMiddleware struct {
        headerName string
        fieldName  string
        cookieName string
        secure     bool
        httpOnly   bool
        sameSite   http.SameSite
        secret     string
        exempt     []string
}

// NewCSRFMiddleware builds a CSRFMiddleware from config. The cookie is set
// non-httpOnly so the client JS can read it; SameSite/Secure follow
// cfg.Session so the cookie is sent on credentialed requests. The signing
// secret is cfg.JWT.CSRFSecret (which falls back to cfg.JWT.Secret when
// unset) so CSRF token signing is decoupled from JWT signing.
func NewCSRFMiddleware(cfg *config.Config) *CSRFMiddleware {
        secret := cfg.JWT.CSRFSecret
        if secret == "" {
                secret = cfg.JWT.Secret
        }
        return &CSRFMiddleware{
                headerName: csrfHeader,
                fieldName:  "csrf_token",
                cookieName: csrfCookie,
                secure:     cfg.Session.Secure,
                httpOnly:   false, // double-submit needs the cookie readable by JS
                sameSite:   session.SameSiteFromString(cfg.Session.SameSite),
                secret:     secret,
        }
}

// Token generates a fresh HMAC-signed CSRF token, sets it as a cookie on the
// response, and returns the token string. Callers typically write the
// returned token into a JSON response so the client can stash it and echo it
// back via X-CSRF-Token on mutations.
func (m *CSRFMiddleware) Token(c *gin.Context) (string, error) {
        nonce, err := randomString(32)
        if err != nil {
                return "", err
        }
        tok := nonce + "." + m.sign(nonce)
        http.SetCookie(c.Writer, &http.Cookie{
                Name:     m.cookieName,
                Value:    tok,
                Path:     "/",
                MaxAge:   int(csrfTokenTTL.Seconds()),
                Secure:   m.secure,
                HttpOnly: m.httpOnly,
                SameSite: m.sameSite,
        })
        return tok, nil
}

// Protect returns a gin.HandlerFunc enforcing CSRF on unsafe methods. Safe
// methods (GET/HEAD/OPTIONS) and registered exempt paths are skipped. On
// unsafe methods the handler reads the token from the X-CSRF-Token header
// and validates both its HMAC signature and equality against the cookie
// value. Mismatches are rejected with 403 Forbidden.
func (m *CSRFMiddleware) Protect() gin.HandlerFunc {
        return func(c *gin.Context) {
                if m.isSafeMethod(c.Request.Method) || m.isExempt(c.Request.URL.Path) {
                        c.Next()
                        return
                }
                cookieTok, err := c.Cookie(m.cookieName)
                if err != nil || cookieTok == "" {
                        utils.Error(c, utils.New(http.StatusForbidden, "missing CSRF cookie"))
                        c.Abort()
                        return
                }
                headerTok := c.GetHeader(m.headerName)
                if headerTok == "" {
                        utils.Error(c, utils.New(http.StatusForbidden, "missing CSRF token"))
                        c.Abort()
                        return
                }
                if !m.valid(headerTok) {
                        utils.Error(c, utils.New(http.StatusForbidden, "invalid CSRF token"))
                        c.Abort()
                        return
                }
                if subtle.ConstantTimeCompare([]byte(headerTok), []byte(cookieTok)) != 1 {
                        utils.Error(c, utils.New(http.StatusForbidden, "CSRF token mismatch"))
                        c.Abort()
                        return
                }
                c.Next()
        }
}

// Exempt registers path prefixes that bypass CSRF validation (e.g. webhook
// receivers that authenticate via signed payloads rather than cookies).
// Prefix match is used so callers can exempt an entire subtree with a single
// entry (e.g. "/webhooks/").
func (m *CSRFMiddleware) Exempt(paths ...string) {
        m.exempt = append(m.exempt, paths...)
}

// IssueToken is a convenience gin handler that issues a CSRF token and
// returns it via JSON. Mount it on GET /csrf/token (or similar) so the
// client can bootstrap its first token after page load.
func (m *CSRFMiddleware) IssueToken(c *gin.Context) {
        tok, err := m.Token(c)
        if err != nil {
                utils.Error(c, utils.ErrInternal)
                return
        }
        utils.OK(c, gin.H{
                "token":  tok,
                "header": m.headerName,
                "cookie": m.cookieName,
                "field":  m.fieldName,
        })
}

// --- internal helpers ---

// isSafeMethod returns true for methods that don't mutate state.
func (m *CSRFMiddleware) isSafeMethod(method string) bool {
        switch strings.ToUpper(method) {
        case http.MethodGet, http.MethodHead, http.MethodOptions:
                return true
        }
        return false
}

// isExempt returns true if path starts with any of the registered exempt
// prefixes.
func (m *CSRFMiddleware) isExempt(path string) bool {
        for _, p := range m.exempt {
                if strings.HasPrefix(path, p) {
                        return true
                }
        }
        return false
}

// sign returns the base64url HMAC-SHA256(secret, nonce).
func (m *CSRFMiddleware) sign(nonce string) string {
        mac := hmac.New(sha256.New, []byte(m.secret))
        mac.Write([]byte(nonce))
        return base64.RawURLEncoding.EncodeToString(mac.Sum(nil))
}

// valid verifies the HMAC of a `nonce.sig` token. The two halves must be
// non-empty and the signature must match HMAC(secret, nonce) under
// constant-time comparison.
func (m *CSRFMiddleware) valid(tok string) bool {
        idx := strings.IndexByte(tok, '.')
        if idx <= 0 || idx == len(tok)-1 {
                return false
        }
        nonce := tok[:idx]
        sig := tok[idx+1:]
        expected := m.sign(nonce)
        return subtle.ConstantTimeCompare([]byte(sig), []byte(expected)) == 1
}

// randomString returns n crypto-random bytes encoded as base64url (no padding).
func randomString(n int) (string, error) {
        b := make([]byte, n)
        if _, err := rand.Read(b); err != nil {
                return "", err
        }
        return base64.RawURLEncoding.EncodeToString(b), nil
}
