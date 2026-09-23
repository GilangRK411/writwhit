// Package popularity — weights.go defines the per-window weight tables that
// drive the composite score computation, plus the WeightVersion constant for
// schema-evolution safety.
//
// All signals are normalised to [0, 1] BEFORE applying weights (see signals.go),
// so the weights are directly comparable. The composite score's theoretical
// maximum is the sum of all weights (e.g. 18.0 for 7d window), but in practice
// most books land in the 2-8 range because no book maxes every signal.
package popularity

// WeightVersion tracks which weight table produced a snapshot. Bump on weight
// or schema changes to invalidate old snapshots (scorer overwrites on next run).
const WeightVersion = 3

// Window constants. The string values are the canonical window labels stored
// in the `window` column and accepted by the /books/popular?window= endpoint.
const (
	Window1d  = "1d"
	Window7d  = "7d"
	Window30d = "30d"
	WindowAll = "all"
)

// AllWindows returns the canonical window labels in schedule order (shortest
// first). Used by the scorer to iterate windows.
func AllWindows() []string {
	return []string{Window1d, Window7d, Window30d, WindowAll}
}

// isValidWindow reports whether s is one of the canonical window labels.
// Used by the service layer to validate the ?window= query param before
// passing it to the repo (defence against SQL injection + clear 400 errors
// for typos like "7days" or "week").
func isValidWindow(s string) bool {
	switch s {
	case Window1d, Window7d, Window30d, WindowAll:
		return true
	}
	return false
}

// WindowDuration returns the time duration covered by a window. The "all"
// window returns a zero duration (meaning "no time filter — use
// book_statistics counters directly").
func WindowDuration(window string) (durationHours int64, isAllTime bool) {
	switch window {
	case Window1d:
		return 24, false
	case Window7d:
		return 7 * 24, false
	case Window30d:
		return 30 * 24, false
	case WindowAll:
		return 0, true
	default:
		return 0, false
	}
}

// HalfLifeHours returns the Hacker-News-style decay half-life for a window.
// Events older than the half-life contribute less than 50% weight.
//
//   - 1d window  → 12h half-life
//   - 7d window  → 3.5d half-life (84h)
//   - 30d window → 15d half-life (360h)
//   - all window → no decay (handled separately — uses raw counters)
func HalfLifeHours(window string) float64 {
	switch window {
	case Window1d:
		return 12.0
	case Window7d:
		return 84.0
	case Window30d:
		return 360.0
	default:
		return 0
	}
}

// WeightTable holds the 11 per-signal weights for a single window. All
// signals are normalised to [0, 1] before these weights are applied, so the
// weights are directly comparable across signals.
type WeightTable struct {
	Like            float64
	Follow          float64
	UniqueReaders   float64
	ChapterReads    float64
	ReadingProgress float64
	ReadThrough     float64
	ChapterUpvotes  float64
	ChapterComments float64
	BayesianRating  float64
	Bookmarks       float64
	Velocity        float64
}

// Weights returns the weight table for the given window. Returns the 7d table
// as a fallback for unknown windows (defensive — the scorer only calls this
// with canonical window labels).
func Weights(window string) WeightTable {
	switch window {
	case Window1d:
		return WeightTable{
			Like: 1.0, Follow: 1.5, UniqueReaders: 2.0,
			ChapterReads: 1.0, ReadingProgress: 1.5, ReadThrough: 2.5,
			ChapterUpvotes: 1.0, ChapterComments: 1.5, BayesianRating: 1.5,
			Bookmarks: 1.5, Velocity: 2.5,
		}
	case Window7d:
		return WeightTable{
			Like: 1.0, Follow: 1.5, UniqueReaders: 2.0,
			ChapterReads: 1.0, ReadingProgress: 1.5, ReadThrough: 3.0,
			ChapterUpvotes: 1.0, ChapterComments: 1.5, BayesianRating: 2.0,
			Bookmarks: 1.5, Velocity: 2.0,
		}
	case Window30d:
		return WeightTable{
			Like: 1.0, Follow: 1.5, UniqueReaders: 2.0,
			ChapterReads: 1.0, ReadingProgress: 1.5, ReadThrough: 2.5,
			ChapterUpvotes: 1.0, ChapterComments: 1.5, BayesianRating: 2.0,
			Bookmarks: 1.5, Velocity: 1.5,
		}
	case WindowAll:
		return WeightTable{
			Like: 0.5, Follow: 1.0, UniqueReaders: 2.0,
			ChapterReads: 1.5, ReadingProgress: 1.5, ReadThrough: 2.0,
			ChapterUpvotes: 1.0, ChapterComments: 1.5, BayesianRating: 3.0,
			Bookmarks: 1.0, Velocity: 0.0,
		}
	default:
		return Weights(Window7d)
	}
}

// botScoreThreshold is the BotScore above which events are skipped by the
// scorer. Mirrors the aggregator's threshold (Phase 1) for consistency.
// Events with BotScore > 0.7 are persisted by the recorder (for analytics)
// but do NOT contribute to popularity scores.
const botScoreThreshold = 0.7

// minRatingPrior is the Bayesian "m" constant — the minimum number of ratings
// required for a book's own rating to be trusted over the global prior.
// With m=10, a book with 2 ratings of 5.0 is pulled strongly toward the
// global average; a book with 500 ratings barely moves.
const minRatingPrior = 10.0

// velocityClamp caps the raw velocity ratio (lastQ+1)/(firstQ+1) before
// normalisation. Without a clamp, a book with firstQ=0 and lastQ=100 would
// produce velocity=101, dominating the composite score.
const velocityClamp = 5.0
