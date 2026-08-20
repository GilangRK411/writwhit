// Package risk scores requests on a 0..1 scale using a weighted sum of
// pluggable rules. Each rule returns a 0..1 match strength which is
// multiplied by the rule's weight; the final score is the sum (capped at 1).
// Default rules cover bot_score, ip_reputation, geo_anomaly, ua_anomaly,
// velocity, failed_attempts, fingerprint_change. Additional rules can be
// added at runtime via AddRule.
package risk

import (
        "net"
        "strings"
)

// rule is a single named scoring function with a weight.
type rule struct {
        name   string
        weight float64
        fn     func(ctx RiskContext) float64 // returns 0..1 match strength
}

// Scorer holds the configured rule set.
type Scorer struct {
        weights map[string]float64
        rules   []rule
}

// NewScorer builds a Scorer with the default rule set and weights.
func NewScorer() *Scorer {
        w := map[string]float64{
                "bot_score":          0.30,
                "ip_reputation":      0.15,
                "geo_anomaly":        0.10,
                "ua_anomaly":         0.10,
                "velocity":           0.10,
                "failed_attempts":    0.15,
                "fingerprint_change": 0.10,
        }
        s := &Scorer{weights: w}
        s.rules = []rule{
                {name: "bot_score", weight: w["bot_score"], fn: ruleBotScore},
                {name: "ip_reputation", weight: w["ip_reputation"], fn: ruleIPReputation},
                {name: "geo_anomaly", weight: w["geo_anomaly"], fn: ruleGeoAnomaly},
                {name: "ua_anomaly", weight: w["ua_anomaly"], fn: ruleUAAnomaly},
                {name: "velocity", weight: w["velocity"], fn: ruleVelocity},
                {name: "failed_attempts", weight: w["failed_attempts"], fn: ruleFailedAttempts},
                {name: "fingerprint_change", weight: w["fingerprint_change"], fn: ruleFingerprintChange},
        }
        return s
}

// Score evaluates every rule against ctx and returns the aggregate score
// (0..1) and the list of triggered rule names.
func (s *Scorer) Score(ctx RiskContext) (float64, []string) {
        var (
                total   float64
                reasons []string
        )
        for _, r := range s.rules {
                match := r.fn(ctx)
                if match <= 0 {
                        continue
                }
                if match > 1 {
                        match = 1
                }
                total += r.weight * match
                reasons = append(reasons, r.name)
        }
        if total > 1.0 {
                total = 1.0
        }
        if total < 0 {
                total = 0
        }
        return total, reasons
}

// AddRule registers an additional scoring rule at runtime. Rules added later
// run after the defaults; their weight is also stored in the weights map.
func (s *Scorer) AddRule(name string, weight float64, fn func(ctx RiskContext) float64) {
        if s.weights == nil {
                s.weights = make(map[string]float64)
        }
        s.weights[name] = weight
        s.rules = append(s.rules, rule{name: name, weight: weight, fn: fn})
}

// --- default rules ---

// ruleBotScore passes through the upstream bot detector score.
func ruleBotScore(ctx RiskContext) float64 {
        if ctx.BotScore <= 0 {
                return 0
        }
        if ctx.BotScore > 1 {
                return 1
        }
        return ctx.BotScore
}

// ruleIPReputation evaluates the IP against a static blocklist (ctx.BlockedIPs)
// and a private/loopback check. Blocked IPs return 1.0; private/loopback IPs
// return 0 (trusted); all other public IPs return a small baseline (0.15) so
// that combined with other signals the score can reach RiskBlock.
//
// This is a lightweight heuristic — a production deployment should wire a real
// IP reputation feed (e.g. a threat-intel API or a local Spamhaus lookup) via
// AddRule("ip_reputation", weight, customFn).
func ruleIPReputation(ctx RiskContext) float64 {
        if ctx.IP == "" {
                return 0.2 // no IP at all is slightly suspicious
        }
        // Check the static blocklist first.
        for _, blocked := range ctx.BlockedIPs {
                blocked = strings.TrimSpace(blocked)
                if blocked == "" {
                        continue
                }
                // Support both exact IP and CIDR match.
                if _, cidr, err := net.ParseCIDR(blocked); err == nil {
                        if ip := net.ParseIP(ctx.IP); ip != nil && cidr.Contains(ip) {
                                return 1.0
                        }
                        continue
                }
                if ctx.IP == blocked {
                        return 1.0
                }
        }
        // Private / loopback IPs are trusted (local dev / internal network).
        ip := net.ParseIP(ctx.IP)
        if ip != nil {
                if ip.IsLoopback() || ip.IsPrivate() || ip.IsLinkLocalUnicast() {
                        return 0
                }
        }
        // Public IP with no reputation data — small baseline so the rule
        // contributes a non-zero signal when combined with other rules.
        return 0.15
}

// ruleGeoAnomaly is a stub — no geo database wired. Returns 0 so it does not
// inflate the score artificially. A production deployment should wire a GeoIP
// database and flag IP/UA timezone mismatches via AddRule.
func ruleGeoAnomaly(ctx RiskContext) float64 { return 0 }

// ruleUAAnomaly flags empty or known-bot UA strings.
func ruleUAAnomaly(ctx RiskContext) float64 {
        ua := strings.ToLower(ctx.UserAgent)
        if ua == "" {
                return 1
        }
        suspicious := []string{"bot", "crawler", "spider", "scrap", "curl", "wget", "python-requests", "httpclient", "headless"}
        for _, s := range suspicious {
                if strings.Contains(ua, s) {
                        return 1
                }
        }
        return 0
}

// ruleVelocity scales linearly with the request count from the velocity
// tracker. The threshold is 60 requests in the sliding window (e.g. 60
// requests / minute = 1 RPS sustained) — at or above that the rule returns
// 1.0. This detects burst attacks that wouldn't trip the rate limiter (which
// allows bursts up to 2x the per-minute budget).
//
// ctx.RequestCount is populated by antiBotMiddleware from the VelocityTracker.
// When it's 0 (tracker not wired or no prior requests) the rule returns 0.
func ruleVelocity(ctx RiskContext) float64 {
        if ctx.RequestCount <= 0 {
                return 0
        }
        const threshold = 60.0
        score := float64(ctx.RequestCount) / threshold
        if score > 1 {
                score = 1
        }
        return score
}

// ruleFailedAttempts scales linearly up to 10 failed attempts.
func ruleFailedAttempts(ctx RiskContext) float64 {
        if ctx.FailedAttempts <= 0 {
                return 0
        }
        score := float64(ctx.FailedAttempts) / 10.0
        if score > 1 {
                score = 1
        }
        return score
}

// ruleFingerprintChange returns a mild score when the fingerprint is missing
// or has no hash; this is informational rather than a hard signal.
func ruleFingerprintChange(ctx RiskContext) float64 {
        if ctx.Fingerprint == nil {
                return 0.5
        }
        if ctx.Fingerprint.Hash == "" {
                return 0.3
        }
        return 0
}