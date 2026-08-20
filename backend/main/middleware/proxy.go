// Package middleware — proxy.go provides a thread-safe trusted-proxy resolver
// used by ClientIP to decide whether X-Forwarded-For / X-Real-IP headers
// should be honoured.
//
// SECURITY: without a trusted-proxy list, any client can spoof its IP by
// setting X-Forwarded-For. This bypasses per-IP rate limits, pollutes session
// IP-binding logs, and lets an attacker forge ACW tokens bound to a victim's
// IP. When TrustedProxies is empty the legacy "trust everything" behaviour is
// retained for backward compatibility, but production deployments behind a
// reverse proxy MUST set TRUSTED_PROXIES.
package middleware

import (
	"net"
	"net/http"
	"strings"
	"sync"
)

// proxyResolver is the package-level trusted-proxy store. It is initialised
// by SetTrustedProxies (called from RegisterMiddlewares during boot) and read
// by ClientIP on every request.
var (
	proxyResolverMu sync.RWMutex
	proxyCIDRs      []*net.IPNet
	proxyIPs        map[string]struct{}
	proxyEnabled    bool // true once SetTrustedProxies has been called with a non-empty list
)

// SetTrustedProxies configures the global trusted-proxy list. Each entry may
// be a plain IP ("127.0.0.1") or a CIDR range ("10.0.0.0/8"). Invalid entries
// are silently skipped (logged by the caller if desired). Passing an empty
// slice disables trusted-proxy enforcement — ClientIP then falls back to
// honouring X-Forwarded-For unconditionally (legacy behaviour).
func SetTrustedProxies(entries []string) {
	proxyResolverMu.Lock()
	defer proxyResolverMu.Unlock()

	proxyCIDRs = proxyCIDRs[:0]
	proxyIPs = make(map[string]struct{})
	proxyEnabled = len(entries) > 0

	for _, e := range entries {
		e = strings.TrimSpace(e)
		if e == "" {
			continue
		}
		// Try CIDR parse first.
		if _, cidr, err := net.ParseCIDR(e); err == nil {
			proxyCIDRs = append(proxyCIDRs, cidr)
			continue
		}
		// Fall back to single-IP parse.
		if ip := net.ParseIP(e); ip != nil {
			proxyIPs[ip.String()] = struct{}{}
			continue
		}
		// Invalid entry — skip silently.
	}
}

// isTrustedProxy reports whether peerIP (the immediate TCP peer) is in the
// trusted-proxy list. Caller must NOT pass a host:port pair — strip the port
// first. When trusted-proxy enforcement is disabled (empty list), returns
// false so ClientIP falls back to the legacy behaviour.
func isTrustedProxy(peerIP string) bool {
	proxyResolverMu.RLock()
	defer proxyResolverMu.RUnlock()

	if !proxyEnabled {
		return false
	}
	// Normalize: strip zone / port remnants.
	if ip := net.ParseIP(peerIP); ip != nil {
		peerIP = ip.String()
	}
	if _, ok := proxyIPs[peerIP]; ok {
		return true
	}
	parsed := net.ParseIP(peerIP)
	if parsed == nil {
		return false
	}
	for _, cidr := range proxyCIDRs {
		if cidr.Contains(parsed) {
			return true
		}
	}
	return false
}

// peerIPFromRemoteAddr extracts the IP portion of r.RemoteAddr (host:port).
// Returns the raw string if no port is present.
func peerIPFromRemoteAddr(remoteAddr string) string {
	// net.SplitHostPort handles "host:port" and "[ipv6]:port".
	if host, _, err := net.SplitHostPort(remoteAddr); err == nil {
		return host
	}
	return remoteAddr
}

// forwardedFor returns the first (left-most) IP from the X-Forwarded-For
// header, or the X-Real-IP value when XFF is absent. Returns "" when neither
// header is present.
func forwardedFor(r *http.Request) string {
	if xff := r.Header.Get("X-Forwarded-For"); xff != "" {
		// The left-most entry is the original client (as set by the first
		// trusted proxy). Commas separate multiple hops.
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
