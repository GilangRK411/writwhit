// Package session — manager.go is the high-level session manager. It wraps
// a Store and handles cookie lifecycle. The cookie value is the session ID;
// refresh-token issuance is handled separately by token.RefreshTokenManager
// at the controller layer (Task 4). Callers wanting to bind a refresh token
// to a session should stash it in SessionData.Metadata["refresh_token"].
package session

import (
        "context"
        "net"
        "net/http"
        "strings"
        "time"

        "github.com/writwhit/backend/main/config"
)

// Manager is the high-level session manager.
type Manager struct {
        store           *Store
        cookieName      string
        ttl             time.Duration
        secure          bool
        httpOnly        bool
        sameSite        http.SameSite
        policy          *Policy
        trustedProxies  []*net.IPNet
        trustedProxyIPs map[string]struct{}
        proxyEnforced   bool
}

// NewManager builds a Manager from config + an existing Store. The Store's
// defaultTTL should match cfg.Session.MaxAge so cookie MaxAge and session
// ExpiresAt agree. TrustedProxies from cfg.Security is parsed into CIDR / IP
// entries so realIP can decide whether to honour X-Forwarded-For.
func NewManager(cfg *config.Config, store *Store) *Manager {
        m := &Manager{
                store:      store,
                cookieName: cfg.Session.CookieName,
                ttl:        cfg.Session.MaxAge,
                secure:     cfg.Session.Secure,
                httpOnly:   cfg.Session.HttpOnly,
                sameSite:   SameSiteFromString(cfg.Session.SameSite),
                policy:     DefaultPolicy(),
        }
        m.parseTrustedProxies(cfg.Security.TrustedProxies)
        m.registerProxyConfig()
        return m
}

// parseTrustedProxies populates the manager's trusted-proxy lookup structures
// from a list of IP / CIDR strings. Invalid entries are silently skipped.
func (m *Manager) parseTrustedProxies(entries []string) {
        m.trustedProxies = m.trustedProxies[:0]
        m.trustedProxyIPs = make(map[string]struct{})
        m.proxyEnforced = len(entries) > 0
        for _, e := range entries {
                e = strings.TrimSpace(e)
                if e == "" {
                        continue
                }
                if _, cidr, err := net.ParseCIDR(e); err == nil {
                        m.trustedProxies = append(m.trustedProxies, cidr)
                        continue
                }
                if ip := net.ParseIP(e); ip != nil {
                        m.trustedProxyIPs[ip.String()] = struct{}{}
                        continue
                }
        }
}

// isTrustedProxy reports whether peerIP is in the manager's trusted-proxy list.
func (m *Manager) isTrustedProxy(peerIP string) bool {
        if !m.proxyEnforced {
                return false
        }
        if ip := net.ParseIP(peerIP); ip != nil {
                peerIP = ip.String()
        }
        if _, ok := m.trustedProxyIPs[peerIP]; ok {
                return true
        }
        parsed := net.ParseIP(peerIP)
        if parsed == nil {
                return false
        }
        for _, cidr := range m.trustedProxies {
                if cidr.Contains(parsed) {
                        return true
                }
        }
        return false
}

// WithPolicy overrides the default policy. Returns m for chaining.
func (m *Manager) WithPolicy(p *Policy) *Manager {
        if p != nil {
                m.policy = p
        }
        return m
}

// Start creates a new session, persists it, and sets the session cookie on w.
// Returns the newly-created SessionData (including the generated ID and
// timestamps).
//
// When the policy's MaxSessionsPerUser is > 0 and the user already has that
// many live sessions, the oldest session is evicted (and its refresh tokens
// revoked) before the new one is created — so login always succeeds.
func (m *Manager) Start(w http.ResponseWriter, r *http.Request, userID, username, ip, ua, fp string) (*SessionData, error) {
        // Enforce MaxSessionsPerUser by evicting the oldest session(s) first.
        if m.policy != nil && m.policy.MaxSessionsPerUser > 0 && userID != "" {
                for m.store.CountForUser(userID) >= m.policy.MaxSessionsPerUser {
                        evicted := m.store.EvictOldestForUser(userID)
                        if evicted == "" {
                                break // no sessions left to evict — shouldn't happen but guard
                        }
                }
        }
        data := SessionData{
                UserID:      userID,
                Username:    username,
                IP:          ip,
                UserAgent:   ua,
                Fingerprint: fp,
                ExpiresAt:   time.Now().UTC().Add(m.ttl),
        }
        sd, err := m.store.Create(r.Context(), data)
        if err != nil {
                return nil, err
        }
        m.setCookie(w, sd.ID)
        return sd, nil
}

// Get reads the session cookie from r and returns the corresponding session.
// Returns *utils.ErrUnauthorized if the cookie is missing or the session is
// expired / revoked / fails the binding policy.
func (m *Manager) Get(r *http.Request) (*SessionData, error) {
        c, err := ParseCookie(r, m.cookieName)
        if err != nil {
                return nil, err
        }
        sd, err := m.store.Get(r.Context(), c.Value)
        if err != nil {
                return nil, err
        }
        if err := m.policy.Validate(sd, sd.Fingerprint, realIP(r), r.UserAgent()); err != nil {
                return nil, err
        }
        return sd, nil
}

// Refresh extends the session's expiry (rolling window) and rewrites the
// cookie. Returns the refreshed session.
func (m *Manager) Refresh(w http.ResponseWriter, r *http.Request) (*SessionData, error) {
        sd, err := m.Get(r)
        if err != nil {
                return nil, err
        }
        now := time.Now().UTC()
        newExp := now.Add(m.ttl)
        if err := m.store.Update(r.Context(), sd.ID, func(d *SessionData) {
                d.LastAccessed = now
                d.ExpiresAt = newExp
        }); err != nil {
                return nil, err
        }
        refreshed, err := m.store.Get(r.Context(), sd.ID)
        if err != nil {
                return nil, err
        }
        m.setCookie(w, refreshed.ID)
        return refreshed, nil
}

// Destroy removes the session and clears the cookie. Idempotent: a missing
// cookie or already-deleted session is not an error.
func (m *Manager) Destroy(w http.ResponseWriter, r *http.Request) error {
        c, err := ParseCookie(r, m.cookieName)
        if err == nil {
                _ = m.store.Delete(r.Context(), c.Value)
        }
        m.clearCookie(w)
        return nil
}

// DestroyAllForUser removes every session belonging to userID. Used by the
// "logout all devices" flow.
func (m *Manager) DestroyAllForUser(userID string) error {
        return m.store.DeleteAllForUser(context.Background(), userID)
}

// GetByID loads a session by ID without reading the cookie. Validation against
// the policy is NOT performed — callers (notably the middleware session guard)
// run policy.Validate themselves so they can distinguish "not found" from
// "validation failed" and react differently. Returns *utils.ErrUnauthorized
// when the session is missing or expired.
func (m *Manager) GetByID(ctx context.Context, id string) (*SessionData, error) {
        return m.store.Get(ctx, id)
}

// RevokeByID deletes a session by ID and clears the session cookie. Idempotent:
// an unknown id is not an error. Used by the session guard when policy
// validation fails (e.g. fingerprint mismatch indicative of session theft).
func (m *Manager) RevokeByID(w http.ResponseWriter, ctx context.Context, id string) error {
        _ = m.store.Delete(ctx, id)
        m.clearCookie(w)
        return nil
}

// RefreshByID extends the session's expiry (rolling window) and rewrites the
// session cookie. Unlike Refresh it does not read the cookie from r — the
// session id is supplied by the caller (typically the JWT sid claim read by
// the session guard). Returns the refreshed session.
func (m *Manager) RefreshByID(w http.ResponseWriter, ctx context.Context, id string) (*SessionData, error) {
        sd, err := m.store.Get(ctx, id)
        if err != nil {
                return nil, err
        }
        now := time.Now().UTC()
        newExp := now.Add(m.ttl)
        if err := m.store.Update(ctx, sd.ID, func(d *SessionData) {
                d.LastAccessed = now
                d.ExpiresAt = newExp
        }); err != nil {
                return nil, err
        }
        refreshed, err := m.store.Get(ctx, sd.ID)
        if err != nil {
                return nil, err
        }
        m.setCookie(w, refreshed.ID)
        return refreshed, nil
}

// TouchByID updates the session's LastAccessed timestamp without changing
// ExpiresAt. Used by the session guard on every request to record activity
// for idle-timeout accounting. Failure is non-fatal; callers typically
// discard the returned error.
func (m *Manager) TouchByID(ctx context.Context, id string) error {
        return m.store.Update(ctx, id, func(d *SessionData) {
                d.LastAccessed = time.Now().UTC()
        })
}

// RevokeAllForSession revokes every refresh token bound to the given session
// ID. Used by single-session logout to ensure refresh tokens are invalidated
// alongside the session (closing the gap where a stolen refresh token could
// still be rotated after the session was destroyed).
func (m *Manager) RevokeAllForSession(ctx context.Context, sessionID string) error {
        return m.store.RevokeAllForSession(ctx, sessionID)
}

// setCookie writes the session cookie with value as the session ID.
func (m *Manager) setCookie(w http.ResponseWriter, value string) {
        maxAge := int(m.ttl.Seconds())
        SetCookie(w, m.cookieName, value, maxAge, m.secure, m.httpOnly, m.sameSite)
}

// clearCookie writes an expired Set-Cookie header.
func (m *Manager) clearCookie(w http.ResponseWriter) {
        ClearCookie(w, m.cookieName, m.secure, m.httpOnly, m.sameSite)
}

// realIP extracts the client IP from r, honouring X-Forwarded-For and
// X-Real-IP headers ONLY when the immediate TCP peer is a trusted proxy.
// When no trusted-proxy list is configured, proxy headers are honoured
// unconditionally (legacy behaviour — NOT safe behind a reverse proxy).
func realIP(r *http.Request) string {
        peer := r.RemoteAddr
        if host, _, err := net.SplitHostPort(peer); err == nil {
                peer = host
        }
        // When proxyEnforced is false (no trusted list), isTrustedProxy returns
        // false, so we fall through to returning the peer IP — but legacy code
        // honoured the headers unconditionally in that case. Preserve that
        // behaviour by checking the headers when enforcement is off OR when the
        // peer is trusted.
        if !managerProxyEnforced() || managerIsTrustedProxy(peer) {
                if fwd := forwardedHeaderValue(r); fwd != "" {
                        return fwd
                }
        }
        return peer
}

// forwardedHeaderValue returns the first IP from X-Forwarded-For, or the
// X-Real-IP value when XFF is absent.
func forwardedHeaderValue(r *http.Request) string {
        if xff := r.Header.Get("X-Forwarded-For"); xff != "" {
                if i := strings.IndexByte(xff, ','); i >= 0 {
                        return strings.TrimSpace(xff[:i])
                }
                return strings.TrimSpace(xff)
        }
        if xr := r.Header.Get("X-Real-IP"); xr != "" {
                return strings.TrimSpace(xr)
        }
        return ""
}

// managerProxyEnforced and managerIsTrustedProxy are package-level helpers
// that defer to the most recently constructed Manager's proxy configuration.
// This keeps realIP (a free function) able to consult the trusted-proxy list
// without needing a Manager receiver. In practice there is only one Manager
// instance per process.
var (
        globalProxyEnforced bool
        globalProxyMgr      *Manager
)

// registerProxyConfig is called by NewManager to publish its proxy
// configuration for use by the package-level realIP helper.
func (m *Manager) registerProxyConfig() {
        globalProxyEnforced = m.proxyEnforced
        globalProxyMgr = m
}

func managerProxyEnforced() bool {
        return globalProxyEnforced
}

func managerIsTrustedProxy(ip string) bool {
        if globalProxyMgr == nil {
                return false
        }
        return globalProxyMgr.isTrustedProxy(ip)
}