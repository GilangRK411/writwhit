// Package risk — checker.go is the high-level entry point. It runs the
// configured Scorer against a RiskContext, then maps the score to a level
// and an action via the Policy. The resulting RiskDecision is consumed by
// middleware to allow / throttle / challenge / block requests.
package risk

import (
        "time"

        "github.com/writwhit/backend/main/security/fingerprint"
)

// RiskContext is the input bundle for risk scoring. Most fields are
// optional; missing fields are treated conservatively (e.g. an empty
// UserAgent raises the ua_anomaly rule).
type RiskContext struct {
        UserID         string
        IP             string
        UserAgent      string
        Path           string
        Method         string
        Fingerprint    *fingerprint.Fingerprint
        BotScore       float64
        FailedAttempts int
        // RequestCount is the number of requests seen from IP within the velocity
        // tracker's sliding window. Populated by antiBotMiddleware from the
        // VelocityTracker; when 0 the velocity rule contributes nothing.
        RequestCount int
        // BlockedIPs is the static denylist (from cfg.Security.BlockedIPs) that
        // the ip_reputation rule treats as maximally suspicious.
        BlockedIPs []string
        Time       time.Time
}

// RiskDecision is the output of Checker.Check.
type RiskDecision struct {
        Score   float64
        Level   RiskLevel
        Action  RiskAction
        Reasons []string
}

// Checker is the high-level risk evaluator.
type Checker struct {
        scorer *Scorer
        policy *Policy
}

// NewChecker builds a Checker over the given scorer and policy.
func NewChecker(scorer *Scorer, policy *Policy) *Checker {
        if scorer == nil {
                scorer = NewScorer()
        }
        if policy == nil {
                policy = DefaultPolicy()
        }
        return &Checker{scorer: scorer, policy: policy}
}

// Check evaluates ctx and returns the resulting RiskDecision.
func (c *Checker) Check(ctx RiskContext) RiskDecision {
        if ctx.Time.IsZero() {
                ctx.Time = time.Now().UTC()
        }
        score, reasons := c.scorer.Score(ctx)
        level := c.policy.LevelFor(score)
        action := c.policy.ActionFor(level)

        // Override the action based on raw failed-attempt count when it exceeds
        // the policy's hard limits. This ensures that an obvious brute-force
        // pattern is blocked even when other rules haven't fired.
        if ctx.FailedAttempts >= c.policy.BlockAt {
                action = RiskBlock
                level = RiskCritical
                reasons = append(reasons, "failed_attempts_block")
        } else if ctx.FailedAttempts >= c.policy.ThrottleAt && action < RiskThrottle {
                action = RiskThrottle
                if level < RiskMedium {
                        level = RiskMedium
                }
                reasons = append(reasons, "failed_attempts_throttle")
        }

        return RiskDecision{
                Score:   score,
                Level:   level,
                Action:  action,
                Reasons: reasons,
        }
}
