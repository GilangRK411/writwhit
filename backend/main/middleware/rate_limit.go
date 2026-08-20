// Package middleware — rate_limit.go implements a per-key token-bucket rate
// limiter built on golang.org/x/time/rate. The limiter maintains a map of
// per-key buckets (keyed by IP or user id) that is cleaned periodically by a
// background goroutine to bound memory usage.
//
// The default key function prefers the authenticated user id (when set on
// the gin context by auth.RequireAuth) and falls back to the client IP. This
// means logged-in users get a single shared bucket across devices, which is
// the desired behaviour for abusive-request protection.
package middleware

import (
        "context"
        "sync"
        "time"

        "github.com/gin-gonic/gin"
        "golang.org/x/time/rate"
        "github.com/writwhit/backend/main/utils"
)

const (
        // defaultCleanupInterval is the period at which the background cleanup
        // goroutine runs to evict idle visitors.
        defaultCleanupInterval = 5 * time.Minute
        // visitorTTL is the idle window after which a visitor's limiter is
        // evicted from the map.
        visitorTTL = 15 * time.Minute
)

// entry bundles a per-key rate.Limiter with its last-seen timestamp so the
// cleanup goroutine can decide which entries to evict.
type entry struct {
        limiter   *rate.Limiter
        lastSeen  time.Time
}

// RateLimiter is a concurrency-safe map of per-key token-bucket limiters.
// The zero value is not usable; construct via NewRateLimiter.
type RateLimiter struct {
        mu          sync.RWMutex
        limit       rate.Limit
        burst       int
        visitors    map[string]*entry
        ttl         time.Duration
        lastCleanup time.Time
}

// NewRateLimiter builds a RateLimiter with the given request-per-second limit
// and burst capacity. A background goroutine evicts idle entries every 5
// minutes; the goroutine runs until the process exits (cancel via passing a
// cancelled context to a manual cleanup call if needed).
func NewRateLimiter(rps float64, burst int) *RateLimiter {
        r := &RateLimiter{
                limit:       rate.Limit(rps),
                burst:       burst,
                visitors:    make(map[string]*entry),
                ttl:         visitorTTL,
                lastCleanup: time.Now(),
        }
        go r.cleanup(context.Background())
        return r
}

// GetLimiter returns the limiter for key, creating one if absent. Safe for
// concurrent use. The entry's lastSeen timestamp is bumped on every call so
// active visitors are never evicted.
func (r *RateLimiter) GetLimiter(key string) *rate.Limiter {
        r.mu.Lock()
        defer r.mu.Unlock()
        e, ok := r.visitors[key]
        if !ok {
                e = &entry{limiter: rate.NewLimiter(r.limit, r.burst)}
                r.visitors[key] = e
        }
        e.lastSeen = time.Now()
        return e.limiter
}

// Allow returns true if key is allowed to proceed (consumes one token from
// the bucket). Returns false when the bucket is exhausted, in which case
// callers typically reject with 429 Too Many Requests.
func (r *RateLimiter) Allow(key string) bool {
        return r.GetLimiter(key).Allow()
}

// Middleware returns a gin.HandlerFunc that rate-limits incoming requests by
// the key returned from keyFn. When keyFn is nil DefaultKeyFunc is used. When
// the limit is exceeded the request is aborted with 429 Too Many Requests.
func (r *RateLimiter) Middleware(keyFn func(*gin.Context) string) gin.HandlerFunc {
        if keyFn == nil {
                keyFn = DefaultKeyFunc
        }
        return func(c *gin.Context) {
                key := keyFn(c)
                if !r.Allow(key) {
                        utils.Error(c, utils.ErrTooManyRequests)
                        c.Abort()
                        return
                }
                c.Next()
        }
}

// cleanup periodically evicts limiter entries that haven't been seen for at
// least r.ttl. It runs as a goroutine launched by NewRateLimiter and stops
// when ctx is cancelled (e.g. via process-exit context).
func (r *RateLimiter) cleanup(ctx context.Context) {
        t := time.NewTicker(defaultCleanupInterval)
        defer t.Stop()
        for {
                select {
                case <-ctx.Done():
                        return
                case <-t.C:
                        r.sweep()
                }
        }
}

// sweep performs a single eviction pass under the write lock.
func (r *RateLimiter) sweep() {
        now := time.Now()
        r.mu.Lock()
        defer r.mu.Unlock()
        for k, e := range r.visitors {
                if now.Sub(e.lastSeen) > r.ttl {
                        delete(r.visitors, k)
                }
        }
        r.lastCleanup = now
}

// DefaultKeyFunc returns the authenticated user id if present on the gin
// context (set by auth.RequireAuth), else the client IP. This gives logged-in
// users a single shared bucket across devices (which is desirable for
// abusive-request protection) and anonymous users a per-IP bucket.
func DefaultKeyFunc(c *gin.Context) string {
        if uid := UserID(c); uid != "" {
                return "user:" + uid
        }
        return "ip:" + ClientIP(c)
}

// ClientIP returns the request's effective client IP.
//
// When a trusted-proxy list is configured (via SetTrustedProxies), proxy
// headers (X-Forwarded-For / X-Real-IP) are honoured ONLY when the immediate
// TCP peer (RemoteAddr) is in the trusted list. This prevents IP spoofing by
// untrusted clients.
//
// When no trusted-proxy list is configured, the legacy behaviour is retained:
// proxy headers are honoured unconditionally. This is NOT safe behind a
// reverse proxy — set TRUSTED_PROXIES in production.
func ClientIP(c *gin.Context) string {
        peer := peerIPFromRemoteAddr(c.Request.RemoteAddr)
        if isTrustedProxy(peer) {
                // The immediate peer is a trusted proxy — honour the forwarded header.
                if fwd := forwardedFor(c.Request); fwd != "" {
                        return fwd
                }
        }
        // Not behind a trusted proxy (or no forwarded header): use the TCP peer.
        return peer
}
