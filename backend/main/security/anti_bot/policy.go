// Package anti_bot — policy.go declares the bot-detection policy: thresholds
// for block / challenge actions, IP allow/deny lists and per-path enablement.
// The policy is consumed by both the Detector (Check → Action) and the
// middleware (decide whether to apply anti-bot on a given path).
package anti_bot

import "strings"

// Action is the policy verdict for a request.
type Action int

const (
	// ActionAllow lets the request through unmodified.
	ActionAllow Action = iota
	// ActionChallenge issues a challenge (e.g. captcha / PoW) before proceeding.
	ActionChallenge
	// ActionBlock rejects the request outright.
	ActionBlock
)

// String returns a human-readable action name.
func (a Action) String() string {
	switch a {
	case ActionAllow:
		return "allow"
	case ActionChallenge:
		return "challenge"
	case ActionBlock:
		return "block"
	}
	return "unknown"
}

// Policy governs the bot-detector decision boundary.
type Policy struct {
	// BlockThreshold is the score at which the detector blocks the request.
	BlockThreshold float64
	// ChallengeThreshold is the score at which the detector issues a challenge.
	ChallengeThreshold float64
	// WhitelistIPs always pass through (skip scoring).
	WhitelistIPs []string
	// BlacklistIPs are always blocked.
	BlacklistIPs []string
	// EnabledPaths, when non-empty, restricts the detector to those paths.
	EnabledPaths []string
	// ExcludedPaths is always skipped regardless of EnabledPaths.
	ExcludedPaths []string
}

// DefaultPolicy returns a sane default policy.
func DefaultPolicy() *Policy {
	return &Policy{
		BlockThreshold:     0.80,
		ChallengeThreshold: 0.40,
		WhitelistIPs:       []string{"127.0.0.1", "::1"},
		BlacklistIPs:       []string{},
		EnabledPaths:       []string{}, // empty = all
		ExcludedPaths:      []string{"/health", "/ready"},
	}
}

// Action maps a detector score and path to an Action. Whitelisted/blacklisted
// IPs are not consulted here (callers should call IsWhitelisted / IsBlacklisted
// explicitly when they have the client IP available).
func (p *Policy) Action(score float64, path string) Action {
	if score >= p.BlockThreshold {
		return ActionBlock
	}
	if score >= p.ChallengeThreshold {
		return ActionChallenge
	}
	return ActionAllow
}

// IsWhitelisted returns true iff ip is on the whitelist.
func (p *Policy) IsWhitelisted(ip string) bool {
	for _, w := range p.WhitelistIPs {
		if strings.EqualFold(w, ip) {
			return true
		}
	}
	return false
}

// IsBlacklisted returns true iff ip is on the blacklist.
func (p *Policy) IsBlacklisted(ip string) bool {
	for _, b := range p.BlacklistIPs {
		if strings.EqualFold(b, ip) {
			return true
		}
	}
	return false
}

// ShouldApply returns true iff the detector should run on path.
func (p *Policy) ShouldApply(path string) bool {
	for _, ex := range p.ExcludedPaths {
		if ex == path {
			return false
		}
	}
	if len(p.EnabledPaths) == 0 {
		return true
	}
	for _, en := range p.EnabledPaths {
		if en == path {
			return true
		}
	}
	return false
}
