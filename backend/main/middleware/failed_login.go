// Package middleware — failed_login.go implements a sliding-window failed-
// login tracker. It records failed authentication attempts per IP (and
// optionally per username) and exposes a Count method so the risk scorer
// can feed the failed_attempts signal into RiskContext.
//
// The tracker is intentionally in-process and in-memory. For a multi-node
// deployment a shared store (Redis) would be needed; for the single-node
// writwhit deployment this is sufficient.
//
// Wiring:
//   - router.NewDeps constructs a FailedLoginTracker and starts its sweeper.
//   - user.Service receives it via SetFailedLoginTracker and calls
//     RecordFailure / RecordSuccess in Login.
//   - antiBotMiddleware reads Count(ip) and passes it to RiskContext.
package middleware

import (
        "context"
        "sync"
        "time"
)

// FailedLoginTracker records failed login attempts in a sliding window.
type FailedLoginTracker struct {
        mu      sync.Mutex
        attempts map[string][]time.Time // key (ip or "ip|username") → timestamps
        window  time.Duration
}

// NewFailedLoginTracker builds a tracker with the given sliding window
// (e.g. 15 minutes). Entries older than the window are pruned on access and
// by a background sweeper.
func NewFailedLoginTracker(window time.Duration) *FailedLoginTracker {
        return &FailedLoginTracker{
                attempts: make(map[string][]time.Time),
                window:   window,
        }
}

// RecordFailure appends a timestamp for the given IP (and optionally
// username — when non-empty, a separate key "ip|username" is also recorded
// so per-account brute-force is visible). Prunes expired entries inline.
func (t *FailedLoginTracker) RecordFailure(ip, username string) {
        if t == nil || ip == "" {
                return
        }
        now := time.Now()
        t.mu.Lock()
        defer t.mu.Unlock()
        t.recordLocked(ip, now)
        if username != "" {
                t.recordLocked(ip+"|"+username, now)
        }
}

// RecordSuccess clears the failure history for the given IP + username
// (a successful login resets the brute-force counter).
func (t *FailedLoginTracker) RecordSuccess(ip, username string) {
        if t == nil || ip == "" {
                return
        }
        t.mu.Lock()
        defer t.mu.Unlock()
        delete(t.attempts, ip)
        if username != "" {
                delete(t.attempts, ip+"|"+username)
        }
}

// Count returns the number of failed attempts recorded for ip within the
// sliding window. This is the value fed into RiskContext.FailedAttempts.
// Returns the per-IP count (not per-username) since the risk scorer runs
// before authentication and only has the IP.
func (t *FailedLoginTracker) Count(ip string) int {
        if t == nil || ip == "" {
                return 0
        }
        t.mu.Lock()
        defer t.mu.Unlock()
        return len(t.pruneLocked(ip))
}

// recordLocked appends ts to the key's slice. Caller must hold t.mu.
func (t *FailedLoginTracker) recordLocked(key string, ts time.Time) {
        t.attempts[key] = append(t.attempts[key], ts)
}

// pruneLocked removes entries older than the window and returns the
// remaining slice. Caller must hold t.mu.
func (t *FailedLoginTracker) pruneLocked(key string) []time.Time {
        cutoff := time.Now().Add(-t.window)
        all := t.attempts[key]
        kept := all[:0]
        for _, ts := range all {
                if ts.After(cutoff) {
                        kept = append(kept, ts)
                }
        }
        if len(kept) == 0 {
                delete(t.attempts, key)
                return nil
        }
        t.attempts[key] = kept
        return kept
}

// StartSweeper launches a background goroutine that periodically evicts
// expired entries so the map does not grow unboundedly for IPs that
// attempted failures then stopped. Cancel via ctx.
func (t *FailedLoginTracker) StartSweeper(ctx context.Context, interval time.Duration) {
        if t == nil || interval <= 0 {
                return
        }
        go func() {
                ticker := time.NewTicker(interval)
                defer ticker.Stop()
                for {
                        select {
                        case <-ctx.Done():
                                return
                        case <-ticker.C:
                                t.sweep()
                        }
                }
        }()
}

// sweep removes all expired entries. Called by the sweeper goroutine.
func (t *FailedLoginTracker) sweep() {
        t.mu.Lock()
        defer t.mu.Unlock()
        cutoff := time.Now().Add(-t.window)
        for key, entries := range t.attempts {
                kept := entries[:0]
                for _, ts := range entries {
                        if ts.After(cutoff) {
                                kept = append(kept, ts)
                        }
                }
                if len(kept) == 0 {
                        delete(t.attempts, key)
                } else {
                        t.attempts[key] = kept
                }
        }
}
