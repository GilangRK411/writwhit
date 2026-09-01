// Package middleware — failed_login.go implements a sliding-window failed-
// login tracker with a hard lockout policy. It records failed authentication
// attempts per IP (and a composite "ip|username" key) and enforces a temporary
// block once MaxAttempts failures accumulate within the configured Window.
//
// Lockout policy (composite key "ip|username"):
//
//   - Each failed login appends a timestamp to the bucket.
//   - Entries older than Window are pruned on every access (sliding window).
//   - When the bucket reaches MaxAttempts entries within Window, the key is
//     locked for LockDuration. The bucket is reset at lock time so the user
//     gets a fresh start after the lock expires (the window no longer holds
//     the old failures).
//   - While locked, ALL login attempts for that (ip|username) — even with
//     the correct password — are rejected by the caller with 429 +
//     Retry-After. The tracker itself does not reject; it only reports
//     state via IsLocked / RetryAfter.
//   - A successful login before the lock clears the bucket (RecordSuccess).
//
// The per-IP bucket (key == ip only) is still maintained for the risk
// scorer's failed_attempts signal (anti-bot middleware reads Count(ip)).
//
// The tracker is intentionally in-process and in-memory. For a multi-node
// deployment a shared store (Redis) would be needed; for the single-node
// writwhit deployment this is sufficient.
//
// Wiring:
//   - router.NewDeps constructs a FailedLoginTracker (configured from
//     cfg.Security.LoginLimit) and starts its sweeper.
//   - user.Service receives it via SetFailedLoginTracker and calls
//     IsLocked / RecordFailure / RecordSuccess in Login.
//   - antiBotMiddleware reads Count(ip) and passes it to RiskContext.
package middleware

import (
	"context"
	"sync"
	"time"
)

// FailedLoginTracker records failed login attempts in a sliding window and
// enforces a temporary lockout once MaxAttempts is reached within Window.
type FailedLoginTracker struct {
	mu sync.Mutex
	attempts map[string][]time.Time
	lockedUntil map[string]time.Time
	window time.Duration
	maxAttempts int
	lockDuration time.Duration
}

// NewFailedLoginTracker builds a tracker with the given sliding window and
// lockout policy. When maxAttempts <= 0 the lockout is disabled (tracker
// falls back to pure recording for the risk scorer). A background goroutine
// evicts expired entries periodically; cancel via ctx on StartSweeper.
func NewFailedLoginTracker(window time.Duration, maxAttempts int, lockDuration time.Duration) *FailedLoginTracker {
	if window <= 0 {
		window = 15 * time.Minute
	}
	if maxAttempts <= 0 {
		maxAttempts = 5
	}
	if lockDuration <= 0 {
		lockDuration = 30 * time.Second
	}
	return &FailedLoginTracker{
		attempts:    make(map[string][]time.Time),
		lockedUntil: make(map[string]time.Time),
		window:      window,
		maxAttempts: maxAttempts,
		lockDuration: lockDuration,
	}
}

// RecordFailure appends a timestamp for the given IP (and optionally the
// composite "ip|username" key). For the composite key, if the key is
// currently locked, the failure is NOT recorded (the lock window supersedes
// the count window — recording more failures during a lock would extend
// the lockout indirectly via the count). When the post-record count reaches
// maxAttempts within window, the key is locked for lockDuration and the
// bucket is reset.
func (t *FailedLoginTracker) RecordFailure(ip, username string) {
	if t == nil || ip == "" {
		return
	}
	now := time.Now()
	t.mu.Lock()
	defer t.mu.Unlock()

	// Per-IP bucket (risk-scorer signal) — always record, prune inline.
	t.recordLocked(ip, now)
	t.pruneLocked(ip)

	// Composite bucket (lockout policy) — skip while locked.
	if username != "" {
		key := ip + "|" + username
		if locked, _ := t.isLockedLocked(key, now); locked {
			return
		}
		t.recordLocked(key, now)
		kept := t.pruneLocked(key)
		if len(kept) >= t.maxAttempts {
			t.lockedUntil[key] = now.Add(t.lockDuration)
			delete(t.attempts, key)
		}
	}
}

// RecordSuccess clears the failure history for the given IP + username
// (a successful login resets the brute-force counter and any active lock
// for that composite key).
func (t *FailedLoginTracker) RecordSuccess(ip, username string) {
	if t == nil || ip == "" {
		return
	}
	t.mu.Lock()
	defer t.mu.Unlock()
	delete(t.attempts, ip)
	if username != "" {
		key := ip + "|" + username
		delete(t.attempts, key)
		delete(t.lockedUntil, key)
	}
}

// IsLocked reports whether the (ip|username) key is currently locked out.
// As a side effect, if the lock has expired the lock entry + any residual
// attempts are cleared (lazy eviction) so the user starts fresh.
func (t *FailedLoginTracker) IsLocked(ip, username string) bool {
	if t == nil || ip == "" || username == "" {
		return false
	}
	key := ip + "|" + username
	t.mu.Lock()
	defer t.mu.Unlock()
	locked, _ := t.isLockedLocked(key, time.Now())
	return locked
}

// RetryAfter returns the number of seconds until the (ip|username) lock
// expires. Returns 0 when the key is not locked (or has just expired).
// Callers should set this as the HTTP "Retry-After" header on 429 responses
// so clients know when to back off.
func (t *FailedLoginTracker) RetryAfter(ip, username string) int {
	if t == nil || ip == "" || username == "" {
		return 0
	}
	key := ip + "|" + username
	t.mu.Lock()
	defer t.mu.Unlock()
	now := time.Now()
	locked, until := t.isLockedLocked(key, now)
	if !locked {
		return 0
	}
	secs := int(until.Sub(now).Seconds())
	if secs < 1 {
		secs = 1
	}
	return secs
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

// isLockedLocked reports whether key is currently locked. If the lock has
// expired, it is lazily evicted (lock entry + any residual attempts are
// cleared) so the user starts fresh. Caller must hold t.mu.
func (t *FailedLoginTracker) isLockedLocked(key string, now time.Time) (bool, time.Time) {
	until, ok := t.lockedUntil[key]
	if !ok {
		return false, time.Time{}
	}
	if now.Before(until) {
		return true, until
	}
	delete(t.lockedUntil, key)
	delete(t.attempts, key)
	return false, time.Time{}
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
// expired entries (both attempts buckets and expired locks) so the maps do
// not grow unboundedly for IPs that attempted failures then stopped. Cancel via ctx.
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

// sweep removes all expired entries (both attempts and locks). Called by
// the sweeper goroutine.
func (t *FailedLoginTracker) sweep() {
	t.mu.Lock()
	defer t.mu.Unlock()
	now := time.Now()
	cutoff := now.Add(-t.window)

	// Prune expired attempts.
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

	// Evict expired locks.
	for key, until := range t.lockedUntil {
		if !now.Before(until) {
			delete(t.lockedUntil, key)
			delete(t.attempts, key)
		}
	}
}