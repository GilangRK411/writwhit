// Package fingerprint — sensor.go performs behavioural / sensor-based bot
// detection. Real browsers leak a lot of "humanness" through mouse movement,
// keystroke cadence, scroll activity, focus time, etc. A bot typically has
// either no events at all (a headless script) or events that are too uniform
// (perfectly-timed keystrokes, linear mouse paths). Detector.Analyze scores
// a SensorData sample on a 0..1 scale.
package fingerprint

import "time"

// MousePoint is a single mouse position sample at time T (unix nanos).
type MousePoint struct {
	X int   `json:"x"`
	Y int   `json:"y"`
	T int64 `json:"t"`
}

// SensorData is the client-collected behavioural sample.
type SensorData struct {
	MouseMovements  []MousePoint
	KeystrokeTimings []int64 // ms between keystrokes
	ScrollEvents    int
	TouchEvents     int
	PageFocusTime   time.Duration
	BotScore        float64 // optional client-side hint (0..1)
}

// Detector applies heuristic rules to a SensorData sample.
type Detector struct {
	minMouseMovements     int
	minKeystrokes         int
	minScrollEvents       int
	perfectTimingMaxVarMS int64 // variance below this counts as "too perfect"
	weights               struct {
		tooFewMouse        float64
		tooFewKeystrokes   float64
		noScroll           float64
		perfectTiming      float64
		clientBotScore     float64
		noFocusTime        float64
	}
}

// NewDetector builds a Detector with sensible default thresholds.
func NewDetector() *Detector {
	d := &Detector{
		minMouseMovements:     10,
		minKeystrokes:         5,
		minScrollEvents:       1,
		perfectTimingMaxVarMS: 50, // <50ms variance looks bot-driven
	}
	d.weights.tooFewMouse = 0.40
	d.weights.tooFewKeystrokes = 0.30
	d.weights.noScroll = 0.20
	d.weights.perfectTiming = 0.30
	d.weights.clientBotScore = 0.50
	d.weights.noFocusTime = 0.20
	return d
}

// Analyze applies the configured heuristics and returns a 0..1 risk score
// together with the list of triggered reasons (machine-readable snake_case
// strings).
func (d *Detector) Analyze(sd SensorData) (riskScore float64, reasons []string) {
	if len(sd.MouseMovements) < d.minMouseMovements {
		riskScore += d.weights.tooFewMouse
		reasons = append(reasons, "too_few_mouse_movements")
	}
	if len(sd.KeystrokeTimings) > 0 && len(sd.KeystrokeTimings) < d.minKeystrokes {
		riskScore += d.weights.tooFewKeystrokes
		reasons = append(reasons, "too_few_keystrokes")
	}
	if len(sd.KeystrokeTimings) >= 2 {
		v := varianceMS(sd.KeystrokeTimings)
		if v >= 0 && v < d.perfectTimingMaxVarMS {
			riskScore += d.weights.perfectTiming
			reasons = append(reasons, "perfect_keystroke_timing")
		}
	}
	if sd.ScrollEvents < d.minScrollEvents {
		riskScore += d.weights.noScroll
		reasons = append(reasons, "no_scroll")
	}
	if sd.PageFocusTime <= 0 {
		riskScore += d.weights.noFocusTime
		reasons = append(reasons, "no_focus_time")
	}
	if sd.BotScore > 0 {
		riskScore += sd.BotScore * d.weights.clientBotScore
		reasons = append(reasons, "client_reported_bot_score")
	}
	if riskScore > 1.0 {
		riskScore = 1.0
	}
	if riskScore < 0 {
		riskScore = 0
	}
	return
}

// Classify maps a 0..1 score to a human-readable verdict:
//   - <0.30: "human"
//   - <0.70: "suspicious"
//   - >=0.70: "bot"
func (d *Detector) Classify(score float64) string {
	switch {
	case score < 0.30:
		return "human"
	case score < 0.70:
		return "suspicious"
	default:
		return "bot"
	}
}

// varianceMS returns the variance of the inter-keystroke timings in ms^2.
func varianceMS(values []int64) int64 {
	if len(values) < 2 {
		return 0
	}
	var sum int64
	for _, v := range values {
		sum += v
	}
	mean := sum / int64(len(values))
	var sq int64
	for _, v := range values {
		diff := v - mean
		sq += diff * diff
	}
	return sq / int64(len(values))
}
