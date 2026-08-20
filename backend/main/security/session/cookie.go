// Package session — cookie.go provides cookie helpers shared by the Manager
// and by middleware that needs to read / write the writwhit session cookie.
// All Set/Clear operations emit a Path="/" cookie; callers wanting different
// paths should write their own http.SetCookie call.
package session

import (
        "net/http"
        "strings"
        "time"

        "github.com/writwhit/backend/main/utils"
)

// CookieName is the default name for the writwhit session cookie. The cookie
// value is the session ID (NOT the refresh token). The refresh token lives in
// a separate cookie (see cfg.Session.RefreshCookieName, default
// "writwhit_refresh") which is set by the user service at login.
const CookieName = "writwhit_session"

// ParseCookie reads a single cookie by name from r. Returns the *http.Cookie
// or *utils.ErrUnauthorized if the cookie is absent.
func ParseCookie(r *http.Request, name string) (*http.Cookie, error) {
        c, err := r.Cookie(name)
        if err != nil {
                if err == http.ErrNoCookie {
                        return nil, utils.ErrUnauthorized
                }
                return nil, utils.Wrap(err, http.StatusBadRequest, "invalid cookie")
        }
        return c, nil
}

// SetCookie writes a Set-Cookie header with the given attributes. maxAge is
// in seconds (per http.Cookie.MaxAge). Use a negative maxAge to delete.
func SetCookie(w http.ResponseWriter, name, value string, maxAge int, secure, httpOnly bool, sameSite http.SameSite) {
        http.SetCookie(w, &http.Cookie{
                Name:     name,
                Value:    value,
                Path:     "/",
                MaxAge:   maxAge,
                Secure:   secure,
                HttpOnly: httpOnly,
                SameSite: sameSite,
        })
}

// ClearCookie writes an expired Set-Cookie header for name, effectively
// instructing the browser to delete it. Attributes must match the cookie
// originally set (path, secure, httpOnly, sameSite) so the browser matches
// the deletion request.
func ClearCookie(w http.ResponseWriter, name string, secure, httpOnly bool, sameSite http.SameSite) {
        http.SetCookie(w, &http.Cookie{
                Name:     name,
                Value:    "",
                Path:     "/",
                MaxAge:   -1,
                Expires:  time.Unix(0, 0),
                Secure:   secure,
                HttpOnly: httpOnly,
                SameSite: sameSite,
        })
}

// SameSiteFromString maps a config string ("lax", "strict", "none") to an
// http.SameSite value. Unknown / empty values default to Lax.
func SameSiteFromString(s string) http.SameSite {
        switch strings.ToLower(strings.TrimSpace(s)) {
        case "strict":
                return http.SameSiteStrictMode
        case "none":
                return http.SameSiteNoneMode
        default:
                return http.SameSiteLaxMode
        }
}
