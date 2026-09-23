// Package popularity — signals.go owns the per-signal computation functions.
// These are PURE functions: they take raw counts / values and return
// normalised signals ready for weighting. The scorer.go file fetches raw
// data from the DB and calls these functions to compute the final components.
//
// Normalisation strategy:
//
//   - Count-based signals (likes, follows, readers, upvotes, comments,
//     bookmarks, chapter_reads): log1p(count) / 10.0, clamped to [0, 1].
//     log1p gives a compressive curve that handles outliers gracefully:
//     0 events    → 0.0
//     10 events   → 0.24
//     100 events  → 0.46
//     1000 events  → 0.69
//     10000 events → 0.92
//     100000+     → 1.0 (clamped)
//   - Rate-based signals (avgProgress, readThrough, bayesianRating):
//     already in a known range, scale to [0, 1] by simple division.
//   - Velocity: Laplace-smoothed ratio clamped to [0, 5], then /5 → [0, 1].
package popularity

import (
	"math"
	"time"
)

// eventBucket is a single (book_id, type, hour) aggregate row from book_events.
// The scorer fetches these in one query for all event types, then calls
// applyDecay to compute the time-decayed contribution per (book, type).
type eventBucket struct {
	BookID     string
	EventType  string
	BucketHour time.Time
	Count      int64
	MaxTime    time.Time
}

// applyDecay computes Σ exp(-Δt / halfLife) × count over a slice of buckets.
// This is the Hacker-News-style time-decayed sum: recent events contribute
// more than old events.
func applyDecay(buckets []eventBucket, now time.Time, halfLifeHours float64) float64 {
	if halfLifeHours <= 0 {
		var sum float64
		for _, b := range buckets {
			sum += float64(b.Count)
		}
		return sum
	}
	var score float64
	for _, b := range buckets {
		deltaHours := now.Sub(b.MaxTime).Hours()
		if deltaHours < 0 {
			deltaHours = 0
		}
		decay := math.Exp(-deltaHours / halfLifeHours)
		score += decay * float64(b.Count)
	}
	return score
}

// log1pNormalized compresses a raw count to [0, 1] via log1p + scale.
// See the package doc for the mapping table. Clamped to 1.0 so outlier books
// (100k+ events) don't dominate the composite score.
func log1pNormalized(count float64) float64 {
	if count <= 0 {
		return 0
	}
	v := math.Log1p(count) / 10.0
	if v > 1.0 {
		return 1.0
	}
	return v
}

// rateNormalized scales a value in [0, max] to [0, 1]. Used for rate-based
// signals (avgProgress / 100, bayesianRating / 5). Clamps to [0, 1] for
// safety against out-of-range inputs.
func rateNormalized(value, max float64) float64 {
	if max <= 0 {
		return 0
	}
	v := value / max
	if v < 0 {
		return 0
	}
	if v > 1 {
		return 1
	}
	return v
}

// computeBayesianRating returns the IMDb-style Bayesian rating.
func computeBayesianRating(ratingSum, ratingCount int64, globalAvg float64) float64 {
	const m = minRatingPrior
	if ratingCount <= 0 {
		return globalAvg
	}
	r := float64(ratingSum) / float64(ratingCount)
	v := float64(ratingCount)
	c := globalAvg
	return (r*v + c*m) / (v + m)
}

// computeReadThroughRate returns the Laplace-smoothed read-through rate.
func computeReadThroughRate(started, completed int64) float64 {
	if started < 0 {
		started = 0
	}
	if completed < 0 {
		completed = 0
	}
	if completed > started && started > 0 {
		completed = started
	}
	return float64(completed+1) / float64(started+2)
}

// computeVelocity returns the Laplace-smoothed velocity ratio, clamped to
// [0, velocityClamp] and then normalised to [0, 1]:
//
// Interpretation:
//   - 0.0  → no recent activity (lastHalf = 0, firstHalf > 0)
//   - 0.2  → flat (lastHalf ≈ firstHalf, ratio ≈ 1.0, /5 → 0.2)
//   - 1.0  → strong upward momentum (lastHalf >> firstHalf, ratio clamped at 5)
func computeVelocity(firstHalf, lastHalf int64) float64 {
	if firstHalf < 0 {
		firstHalf = 0
	}
	if lastHalf < 0 {
		lastHalf = 0
	}
	raw := float64(lastHalf+1) / float64(firstHalf+1)
	if raw > velocityClamp {
		raw = velocityClamp
	}
	return raw / velocityClamp
}

// bookSignals holds all computed (raw) signals for a single book in a single window.
type bookSignals struct {
	bookID string
	likesDecayed     float64
	followsDecayed   float64
	upvotesDecayed   float64
	commentsDecayed  float64
	bookmarksDecayed float64
	chapterReadsDec  float64
	uniqueReaders int64
	avgProgress   float64
	readThroughRate float64
	bayesianRating  float64
	velocity        float64
	eventsCount int
}

// componentBreakdown holds the 7 weighted cluster scores. The composite Score
// is the sum of all 7.
type componentBreakdown struct {
	Likes      float64
	Follows    float64
	Reads      float64
	Through    float64
	Rating     float64
	Discussion float64
	Velocity   float64
}

// computeComponents applies weights to raw signals → 7 cluster components + composite score.
// Normalisation happens HERE so the fetcher stays simple (raw counts only).
func computeComponents(sig bookSignals, w WeightTable) (componentBreakdown, float64) {
	normLikes := log1pNormalized(sig.likesDecayed)
	normFollows := log1pNormalized(sig.followsDecayed)
	normReaders := log1pNormalized(float64(sig.uniqueReaders))
	normChapterReads := log1pNormalized(sig.chapterReadsDec)
	normUpvotes := log1pNormalized(sig.upvotesDecayed)
	normComments := log1pNormalized(sig.commentsDecayed)
	normBookmarks := log1pNormalized(sig.bookmarksDecayed)
	normProgress := rateNormalized(sig.avgProgress, 100.0)
	normThrough := rateNormalized(sig.readThroughRate, 1.0)
	normRating := rateNormalized(sig.bayesianRating, 5.0)
	normVelocity := sig.velocity
	c := componentBreakdown{
		Likes:      w.Like*normLikes + w.Bookmarks*normBookmarks + w.ChapterUpvotes*normUpvotes,
		Follows:    w.Follow * normFollows,
		Reads:      w.UniqueReaders*normReaders + w.ChapterReads*normChapterReads + w.ReadingProgress*normProgress,
		Through:    w.ReadThrough * normThrough,
		Rating:     w.BayesianRating * normRating,
		Discussion: w.ChapterComments * normComments,
		Velocity:   w.Velocity * normVelocity,
	}
	total := c.Likes + c.Follows + c.Reads + c.Through + c.Rating + c.Discussion + c.Velocity
	return c, total
}
