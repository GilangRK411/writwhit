// Package risk — velocity.go implements a per-IP request-velocity tracker.
// It maintains a sliding window of request timestamps per IP so the
// ruleVelocity scorer can detect burst patterns that wouldn't trip the
// rate limiter (which allows short bursts up to 2x the per-minute budget).
//
// The tracker is in-process and in-memory. For a multi-node deployment a
// shared store (Redis) would be needed.
package risk

import (
	"context"
	"sync"
	"time"
)

// VelocityTracker records request timestamps per IP in a sliding window.
type VelocityTracker struct {
	mu      sync.Mutex
	window  time.Duration
	requests map[string][]time.Time // IP → timestamps
}

// NewVelocityTracker builds a tracker with the given sliding window
// (e.g. 1 minute). Entries older than the window are pruned on access and
// by a background sweeper.
func NewVelocityTracker(window time.Duration) *VelocityTracker {
	return &VelocityTracker{
		window:   window,
		requests: make(map[string][]time.Time),
	}
}

// Record appends a timestamp for ip and returns the current count within
// the window. This is called by antiBotMiddleware on every request.
func (t *VelocityTracker) Record(ip string) int {
	if t == nil || ip == "" {
		return 0
	}
	now := time.Now()
	cutoff := now.Add(-t.window)
	t.mu.Lock()
	defer t.mu.Unlock()
	// Prune expired entries.
	entries := t.requests[ip]
	kept := entries[:0]
	for _, ts := range entries {
		if ts.After(cutoff) {
			kept = append(kept, ts)
		}
	}
	kept = append(kept, now)
	t.requests[ip] = kept
	return len(kept)
}

// Count returns the number of requests recorded for ip within the window,
// without appending a new entry. Used when you want to read the current
// velocity without contributing to it.
func (t *VelocityTracker) Count(ip string) int {
	if t == nil || ip == "" {
		return 0
	}
	cutoff := time.Now().Add(-t.window)
	t.mu.Lock()
	defer t.mu.Unlock()
	entries := t.requests[ip]
	count := 0
	for _, ts := range entries {
		if ts.After(cutoff) {
			count++
		}
	}
	return count
}

// StartSweeper launches a background goroutine that periodically evicts
// expired entries so the map does not grow unboundedly for IPs that stopped
// making requests. Cancel via ctx.
func (t *VelocityTracker) StartSweeper(ctx context.Context, interval time.Duration) {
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

// sweep removes all expired entries.
func (t *VelocityTracker) sweep() {
	cutoff := time.Now().Add(-t.window)
	t.mu.Lock()
	defer t.mu.Unlock()
	for ip, entries := range t.requests {
		kept := entries[:0]
		for _, ts := range entries {
			if ts.After(cutoff) {
				kept = append(kept, ts)
			}
		}
		if len(kept) == 0 {
			delete(t.requests, ip)
		} else {
			t.requests[ip] = kept
		}
	}
}
