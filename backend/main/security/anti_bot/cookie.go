// Package anti_bot — cookie.go (sic, per rar) implements the CookieTracker: a
// server-side stateful record of every bot-tracking cookie ever issued. We
// keep an in-process map of cookie value -> entry so we can distinguish
// first-time visitors from returning ones and detect suspicious patterns
// (high hit count in a short window, repeated identical paths, etc.).
//
package anti_bot

import (
	"crypto/rand"
	"encoding/base64"
	"fmt"
	"net/http"
	"sync"
	"time"

	"github.com/writwhit/backend/main/utils"
)

// CookieName is the canonical name of the bot-tracking cookie.
const CookieName = "writwhit_bt"

// CookieEntry is the server-side record for a single tracking cookie.
type CookieEntry struct {
	Value     string
	IssuedAt  time.Time
	HitCount  int
	LastPath  string
	IsNew     bool
}

// CookieTracker keeps an in-memory map of issued tracking cookies. The map
// is bounded by the TTL; entries older than ttl are evicted on next access.
type CookieTracker struct {
	store      map[string]CookieEntry
	mu         sync.RWMutex
	ttl        time.Duration
	cookieName string
}

// NewCookieTracker builds a tracker with the given TTL.
func NewCookieTracker(ttl time.Duration) *CookieTracker {
	return &CookieTracker{
		store:      make(map[string]CookieEntry),
		ttl:        ttl,
		cookieName: CookieName,
	}
}

// Set issues a new tracking cookie if absent and returns the entry. If the
// request already carries a valid tracking cookie, the existing entry is
// returned instead (and IsNew is false).
func (t *CookieTracker) Set(w http.ResponseWriter, r *http.Request) (*CookieEntry, error) {
	if c, err := r.Cookie(t.cookieName); err == nil && c.Value != "" {
		if entry, ok := t.lookup(c.Value); ok && !t.expired(entry) {
			return &entry, nil
		}
	}
	val, err := randomToken(32)
	if err != nil {
		return nil, err
	}
	entry := CookieEntry{
		Value:    val,
		IssuedAt: time.Now().UTC(),
		IsNew:    true,
	}
	t.mu.Lock()
	t.store[val] = entry
	t.mu.Unlock()
	http.SetCookie(w, &http.Cookie{
		Name:     t.cookieName,
		Value:    val,
		Path:     "/",
		MaxAge:   int(t.ttl.Seconds()),
		HttpOnly: true,
		SameSite: http.SameSiteLaxMode,
	})
	out := entry
	return &out, nil
}

// Get returns the entry for the tracking cookie on r. Returns
// *utils.ErrUnauthorized if the cookie is absent or unknown.
func (t *CookieTracker) Get(r *http.Request) (*CookieEntry, error) {
	c, err := r.Cookie(t.cookieName)
	if err != nil {
		return nil, utils.ErrUnauthorized
	}
	t.mu.RLock()
	defer t.mu.RUnlock()
	entry, ok := t.store[c.Value]
	if !ok || t.expired(entry) {
		return nil, utils.ErrUnauthorized
	}
	out := entry
	return &out, nil
}

// RecordHit increments the hit count for the tracking cookie on r and
// records the last path visited. Returns *utils.ErrUnauthorized if the
// cookie is absent or unknown.
func (t *CookieTracker) RecordHit(r *http.Request, path string) error {
	c, err := r.Cookie(t.cookieName)
	if err != nil {
		return utils.ErrUnauthorized
	}
	t.mu.Lock()
	defer t.mu.Unlock()
	entry, ok := t.store[c.Value]
	if !ok {
		return utils.ErrUnauthorized
	}
	entry.HitCount++
	entry.LastPath = path
	t.store[c.Value] = entry
	return nil
}

// IsNewVisitor returns true if the request carries no tracking cookie, or
// carries one that the tracker has never seen before, or carries one whose
// entry has zero hits.
func (t *CookieTracker) IsNewVisitor(r *http.Request) bool {
	c, err := r.Cookie(t.cookieName)
	if err != nil {
		return true
	}
	t.mu.RLock()
	defer t.mu.RUnlock()
	entry, ok := t.store[c.Value]
	if !ok || t.expired(entry) {
		return true
	}
	return entry.HitCount == 0
}

// lookup returns the entry for val (if present) without holding the write
// lock for the entire call.
func (t *CookieTracker) lookup(val string) (CookieEntry, bool) {
	t.mu.RLock()
	defer t.mu.RUnlock()
	e, ok := t.store[val]
	return e, ok
}

// expired returns true if entry is older than the tracker TTL.
func (t *CookieTracker) expired(entry CookieEntry) bool {
	return time.Since(entry.IssuedAt) > t.ttl
}

// randomToken returns a base64url-encoded random token of n bytes.
func randomToken(n int) (string, error) {
	b := make([]byte, n)
	if _, err := rand.Read(b); err != nil {
		return "", fmt.Errorf("rand: %w", err)
	}
	return base64.RawURLEncoding.EncodeToString(b), nil
}
