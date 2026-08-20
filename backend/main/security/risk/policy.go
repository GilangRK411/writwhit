// Package risk — policy.go declares the risk thresholds and the mapping
// from a risk score to a RiskLevel and from a RiskLevel to a RiskAction.
// The defaults are conservative; production deployments should tune them
// based on observed traffic.
package risk

import "time"

// RiskLevel is the categorical severity of a risk score.
type RiskLevel int

const (
	// RiskLow means the request is essentially benign.
	RiskLow RiskLevel = iota
	// RiskMedium means the request is somewhat suspicious and should be
	// throttled or watched.
	RiskMedium
	// RiskHigh means the request is suspicious and should be challenged.
	RiskHigh
	// RiskCritical means the request is almost certainly malicious and
	// should be blocked.
	RiskCritical
)

// String returns a human-readable level name.
func (l RiskLevel) String() string {
	switch l {
	case RiskLow:
		return "low"
	case RiskMedium:
		return "medium"
	case RiskHigh:
		return "high"
	case RiskCritical:
		return "critical"
	}
	return "unknown"
}

// RiskAction is the prescribed response to a risk decision.
type RiskAction int

const (
	// RiskAllow lets the request through.
	RiskAllow RiskAction = iota
	// RiskThrottle rate-limits the request.
	RiskThrottle
	// RiskChallenge issues a challenge (captcha / PoW).
	RiskChallenge
	// RiskBlock rejects the request.
	RiskBlock
)

// String returns a human-readable action name.
func (a RiskAction) String() string {
	switch a {
	case RiskAllow:
		return "allow"
	case RiskThrottle:
		return "throttle"
	case RiskChallenge:
		return "challenge"
	case RiskBlock:
		return "block"
	}
	return "unknown"
}

// Policy governs the score→level and level→action mappings.
type Policy struct {
	// LowThreshold is the score at which RiskMedium begins.
	LowThreshold float64
	// MediumThreshold is the score at which RiskHigh begins.
	MediumThreshold float64
	// HighThreshold is the score at which RiskCritical begins.
	HighThreshold float64
	// ThrottleAt is the failed-attempt count at which throttling kicks in.
	ThrottleAt int
	// BlockAt is the failed-attempt count at which blocking kicks in.
	BlockAt int
	// FailedLoginWindow is the sliding window over which failed attempts
	// are counted.
	FailedLoginWindow time.Duration
}

// DefaultPolicy returns a sane default policy.
func DefaultPolicy() *Policy {
	return &Policy{
		LowThreshold:      0.25,
		MediumThreshold:   0.50,
		HighThreshold:     0.75,
		ThrottleAt:        5,
		BlockAt:           15,
		FailedLoginWindow: 15 * time.Minute,
	}
}

// LevelFor maps a 0..1 score to a RiskLevel.
func (p *Policy) LevelFor(score float64) RiskLevel {
	switch {
	case score >= p.HighThreshold:
		return RiskCritical
	case score >= p.MediumThreshold:
		return RiskHigh
	case score >= p.LowThreshold:
		return RiskMedium
	default:
		return RiskLow
	}
}

// ActionFor maps a RiskLevel to a RiskAction.
func (p *Policy) ActionFor(level RiskLevel) RiskAction {
	switch level {
	case RiskCritical:
		return RiskBlock
	case RiskHigh:
		return RiskChallenge
	case RiskMedium:
		return RiskThrottle
	default:
		return RiskAllow
	}
}
