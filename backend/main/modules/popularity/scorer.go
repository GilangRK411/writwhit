// Package popularity — scorer.go is the background worker that recomputes
// popularity snapshots on a TIERED schedule:
//
//	 - 1d window  → every 5 min  (most dynamic, drives /books/trending) 
//   - 7d window  → every 15 min  (most dynamic, drives /books/trending)
//   - 30d window → every 60 min (more stable, fewer recomputations needed)
//   - all window → every 120 min (most stable, only changes on new engagement)
//
// Each window runs in its own goroutine with its own ticker. On each tick,
// computeWindow fetches all signals from the DB, computes per-book composite
// scores, and upserts the batch atomically.
package popularity

import (
	"context"
	"fmt"
	"time"

	"go.uber.org/zap"
	"gorm.io/gorm"

	"github.com/writwhit/backend/main/database"
	"github.com/writwhit/backend/main/logger"
	"github.com/writwhit/backend/main/modules/bookstatistics"
)

// Scorer is the background worker that recomputes popularity snapshots.
// Construct once via NewScorer and call Start to launch the tiered workers.
type Scorer struct {
	db        *gorm.DB
	repo      Repository
	bookStats bookstatistics.Repository
	logger    *zap.Logger
}

// NewScorer builds a Scorer. db may be nil (falls back to database.GetDB()).
// bookStats may be nil (the "all" window fast path is skipped in that case).
func NewScorer(db *gorm.DB, repo Repository, bookStats bookstatistics.Repository, log *zap.Logger) *Scorer {
	if db == nil {
		db = database.GetDB()
	}
	if log == nil {
		log = logger.L
	}
	return &Scorer{db: db, repo: repo, bookStats: bookStats, logger: log}
}

// Start launches 4 goroutines (one per window) with the tiered schedule:
//   - 1d window  → every 5 min  (real-time trending, most dynamic)
//   - 7d window  → every 15 min (weekly trending)
//   - 30d window → every 60 min (monthly trending)
//   - all window → every 120 min (all-time ranking, most stable)
func (s *Scorer) Start(ctx context.Context) {
	if s == nil || s.repo == nil {
		s.logger.Warn("popularity scorer: not starting (repo not configured)")
		return
	}
	go s.runWindow(ctx, Window1d, 5*time.Minute)
	go s.runWindow(ctx, Window7d, 15*time.Minute)
	go s.runWindow(ctx, Window30d, 60*time.Minute)
	go s.runWindow(ctx, WindowAll, 120*time.Minute)
	s.logger.Info("popularity scorer started",
		zap.String("windows", "1d=5min, 7d=15min, 30d=60min, all=120min"))
}

// runWindow is the per-window worker loop. Runs computeWindow once on
// startup, then on every tick until ctx is cancelled.
func (s *Scorer) runWindow(ctx context.Context, window string, interval time.Duration) {
	s.computeWindow(ctx, window)

	ticker := time.NewTicker(interval)
	defer ticker.Stop()
	for {
		select {
		case <-ctx.Done():
			s.logger.Info("popularity scorer: stopping window", zap.String("window", window))
			return
		case <-ticker.C:
			s.computeWindow(ctx, window)
		}
	}
}

// computeWindow fetches all signals for the given window, computes per-book
// composite scores, and upserts the batch.
func (s *Scorer) computeWindow(ctx context.Context, window string) {
	start := time.Now()
	isAllTime := window == WindowAll

	// 1. Compute global rating average (Bayesian C constant).
	globalAvg, err := s.fetchGlobalRatingAvg(ctx)
	if err != nil {
		s.logger.Warn("popularity scorer: global avg failed",
			zap.String("window", window), zap.Error(err))
		return
	}

	// 2. Fetch all signals.
	var signals map[string]*bookSignals
	if isAllTime {
		signals, err = s.fetchAllTimeSignals(ctx, globalAvg)
	} else {
		signals, err = s.fetchWindowedSignals(ctx, window, globalAvg)
	}
	if err != nil {
		s.logger.Warn("popularity scorer: fetch signals failed",
			zap.String("window", window), zap.Error(err))
		return
	}
	if len(signals) == 0 {
		s.logger.Debug("popularity scorer: no active books",
			zap.String("window", window))
		return
	}

	// 3. Compute components + score per book.
	w := Weights(window)
	snapshots := make([]*BookPopularitySnapshot, 0, len(signals))
	now := time.Now().UTC()
	for _, sig := range signals {
		components, total := computeComponents(*sig, w)
		snapshots = append(snapshots, &BookPopularitySnapshot{
			BookID:              sig.bookID,
			Window:              window,
			Score:               total,
			ComponentLikes:      components.Likes,
			ComponentFollows:    components.Follows,
			ComponentReads:      components.Reads,
			ComponentThrough:    components.Through,
			ComponentRating:     components.Rating,
			ComponentDiscussion: components.Discussion,
			ComponentVelocity:   components.Velocity,
			EventsCount:         sig.eventsCount,
			WeightVersion:       WeightVersion,
			ComputedAt:          now,
		})
	}

	// 4. Upsert batch atomically.
	if err := s.repo.UpsertBatch(ctx, snapshots); err != nil {
		s.logger.Warn("popularity scorer: upsert failed",
			zap.String("window", window), zap.Int("books", len(snapshots)), zap.Error(err))
		return
	}

	s.logger.Info("popularity scorer: run complete",
		zap.String("window", window),
		zap.Int("books", len(snapshots)),
		zap.Duration("elapsed", time.Since(start)))
}

// --- Signal fetchers ---

// bucketRow is the scanned result of the bucketed-events query.
type bucketRow struct {
	BookID  string    `gorm:"column:book_id"`
	Type    string    `gorm:"column:type"`
	Bucket  time.Time `gorm:"column:bucket"`
	Count   int64     `gorm:"column:count"`
	MaxTime time.Time `gorm:"column:max_time"`
}

// uniqueReaderRow is the scanned result of the unique-readers query.
type uniqueReaderRow struct {
	BookID        string `gorm:"column:book_id"`
	UniqueReaders int64  `gorm:"column:unique_readers"`
}

// avgProgressRow is the scanned result of the avg-progress query.
type avgProgressRow struct {
	BookID      string  `gorm:"column:book_id"`
	AvgProgress float64 `gorm:"column:avg_progress"`
}

// readThroughRow is the scanned result of the read-through query.
type readThroughRow struct {
	BookID    string `gorm:"column:book_id"`
	Started   int64  `gorm:"column:started"`
	Completed int64  `gorm:"column:completed"`
}

// velocityRow is the scanned result of the velocity query.
type velocityRow struct {
	BookID    string `gorm:"column:book_id"`
	FirstHalf int64  `gorm:"column:first_half"`
	LastHalf  int64  `gorm:"column:last_half"`
}

// statRow is the scanned result of the book_statistics query (all-time).
type statRow struct {
	BookID              string `gorm:"column:book_id"`
	LikeCount           int64  `gorm:"column:like_count"`
	FollowerCount       int64  `gorm:"column:follower_count"`
	UniqueReaderCount   int64  `gorm:"column:unique_reader_count"`
	TotalChapterReads   int64  `gorm:"column:total_chapter_reads"`
	ChapterUpvoteCount  int64  `gorm:"column:chapter_upvote_count"`
	ChapterCommentCount int64  `gorm:"column:chapter_comment_count"`
	CommentCount        int64  `gorm:"column:comment_count"`
	BookmarkCount       int64  `gorm:"column:bookmark_count"`
	RatingCount         int64  `gorm:"column:rating_count"`
	RatingSum           int64  `gorm:"column:rating_sum"`
}

// fetchGlobalRatingAvg computes the Bayesian C constant (global average
// rating across all books with at least 1 rating). Cached per scorer run.
func (s *Scorer) fetchGlobalRatingAvg(ctx context.Context) (float64, error) {
	var avg float64
	err := s.db.WithContext(ctx).
		Model(&bookstatistics.BookStatistics{}).
		Where("rating_count > 0").
		Select("COALESCE(AVG(rating_sum::float / rating_count), 0)").
		Row().Scan(&avg)
	return avg, err
}

// fetchWindowedSignals fetches all signals for a 7d or 30d window by scanning
// book_events (with time filter) + chapter_reading_progress.
func (s *Scorer) fetchWindowedSignals(ctx context.Context, window string, globalAvg float64) (map[string]*bookSignals, error) {
	durationHours, _ := WindowDuration(window)
	if durationHours <= 0 {
		return nil, fmt.Errorf("popularity: invalid windowed duration for %q", window)
	}
	now := time.Now().UTC()
	windowStart := now.Add(-time.Duration(durationHours) * time.Hour)
	halfLife := HalfLifeHours(window)

	signals := make(map[string]*bookSignals)

	// 1. Fetch bucketed book-level events (likes, bookmarks, upvotes, comments, chapter_reads).
	var buckets []bucketRow
	bookEventTypes := []string{
		"book.liked", "book.bookmarked", "chapter.upvoted",
		"chapter.comment_created", "book.comment_created", "chapter.read",
	}
	if err := s.db.WithContext(ctx).Raw(`
SELECT book_id, type,
       DATE_TRUNC('hour', created_at) AS bucket,
       COUNT(*) AS count,
       MAX(created_at) AS max_time
FROM book_events
WHERE created_at > ? AND created_at <= ?
  AND bot_score <= ? AND book_id != ''
  AND type IN ?
GROUP BY book_id, type, bucket
`, windowStart, now, botScoreThreshold, bookEventTypes).Scan(&buckets).Error; err != nil {
		return nil, fmt.Errorf("fetch buckets: %w", err)
	}

	typeCounts := make(map[string]map[string]float64)
	for _, b := range buckets {
		if typeCounts[b.BookID] == nil {
			typeCounts[b.BookID] = make(map[string]float64)
		}
		typeCounts[b.BookID][b.Type] += 0
	}
	type bucketKey struct {
		bookID string
		evType string
	}
	groupedBuckets := make(map[bucketKey][]eventBucket)
	for _, b := range buckets {
		k := bucketKey{b.BookID, b.Type}
		groupedBuckets[k] = append(groupedBuckets[k], eventBucket{
			BookID:     b.BookID,
			EventType:  b.Type,
			BucketHour: b.Bucket,
			Count:      b.Count,
			MaxTime:    b.MaxTime,
		})
	}
	for k, bs := range groupedBuckets {
		sig := signals[k.bookID]
		if sig == nil {
			sig = &bookSignals{bookID: k.bookID}
			signals[k.bookID] = sig
		}
		decayed := applyDecay(bs, now, halfLife)
		switch k.evType {
		case "book.liked":
			sig.likesDecayed = decayed
		case "book.bookmarked":
			sig.bookmarksDecayed = decayed
		case "chapter.upvoted":
			sig.upvotesDecayed = decayed
		case "chapter.comment_created", "book.comment_created":
			sig.commentsDecayed += decayed
		case "chapter.read":
			sig.chapterReadsDec = decayed
		}
		sig.eventsCount += int(decayed)
	}

	// 2. Fetch decayed follow counts (TargetUserID → book_id via books join).
	var followBuckets []bucketRow
	if err := s.db.WithContext(ctx).Raw(`
SELECT b.id AS book_id, 'user.followed' AS type,
       DATE_TRUNC('hour', be.created_at) AS bucket,
       COUNT(*) AS count,
       MAX(be.created_at) AS max_time
FROM book_events be
JOIN books b ON b.user_id = be.target_user_id
WHERE be.created_at > ? AND be.created_at <= ?
  AND be.bot_score <= ? AND be.type = 'user.followed'
GROUP BY b.id, bucket
`, windowStart, now, botScoreThreshold).Scan(&followBuckets).Error; err != nil {
		s.logger.Warn("popularity scorer: follow buckets failed", zap.Error(err))
	} else {
		followByBook := make(map[string][]eventBucket)
		for _, b := range followBuckets {
			followByBook[b.BookID] = append(followByBook[b.BookID], eventBucket{
				BookID: b.BookID, EventType: b.Type,
				BucketHour: b.Bucket, Count: b.Count, MaxTime: b.MaxTime,
			})
		}
		for bookID, bs := range followByBook {
			sig := signals[bookID]
			if sig == nil {
				sig = &bookSignals{bookID: bookID}
				signals[bookID] = sig
			}
			sig.followsDecayed = applyDecay(bs, now, halfLife)
			sig.eventsCount += int(sig.followsDecayed)
		}
	}

	// 3. Fetch unique readers per book.
	var uniqueReaders []uniqueReaderRow
	if err := s.db.WithContext(ctx).Raw(`
SELECT book_id, COUNT(DISTINCT user_id) AS unique_readers
FROM chapter_reading_progress
WHERE read_at > ? AND read_at <= ? AND book_id != ''
GROUP BY book_id
`, windowStart, now).Scan(&uniqueReaders).Error; err != nil {
		s.logger.Warn("popularity scorer: unique readers failed", zap.Error(err))
	} else {
		for _, r := range uniqueReaders {
			sig := signals[r.BookID]
			if sig == nil {
				sig = &bookSignals{bookID: r.BookID}
				signals[r.BookID] = sig
			}
			sig.uniqueReaders = r.UniqueReaders
		}
	}

	// 4. Fetch average progress per book.
	var avgProgress []avgProgressRow
	if err := s.db.WithContext(ctx).Raw(`
SELECT book_id, AVG(progress) AS avg_progress
FROM chapter_reading_progress
WHERE read_at > ? AND read_at <= ? AND book_id != ''
GROUP BY book_id
`, windowStart, now).Scan(&avgProgress).Error; err != nil {
		s.logger.Warn("popularity scorer: avg progress failed", zap.Error(err))
	} else {
		for _, r := range avgProgress {
			sig := signals[r.BookID]
			if sig == nil {
				sig = &bookSignals{bookID: r.BookID}
				signals[r.BookID] = sig
			}
			sig.avgProgress = r.AvgProgress
		}
	}

	// 5. Fetch read-through rate.
	var readThrough []readThroughRow
	if err := s.db.WithContext(ctx).Raw(`
WITH chapter_bounds AS (
  SELECT book_id, MIN("order") AS min_order, MAX("order") AS max_order
  FROM chapters GROUP BY book_id
),
first_last AS (
  SELECT cb.book_id,
    (SELECT id FROM chapters WHERE book_id = cb.book_id AND "order" = cb.min_order LIMIT 1) AS first_chapter_id,
    (SELECT id FROM chapters WHERE book_id = cb.book_id AND "order" = cb.max_order LIMIT 1) AS last_chapter_id
  FROM chapter_bounds cb
)
SELECT fl.book_id,
  (SELECT COUNT(DISTINCT user_id) FROM chapter_reading_progress
   WHERE chapter_id = fl.first_chapter_id AND read_at > ? AND read_at <= ?) AS started,
  (SELECT COUNT(DISTINCT user_id) FROM chapter_reading_progress
   WHERE chapter_id = fl.last_chapter_id AND completed_at IS NOT NULL
     AND completed_at > ? AND completed_at <= ?) AS completed
FROM first_last fl
WHERE fl.first_chapter_id IS NOT NULL AND fl.last_chapter_id IS NOT NULL
`, windowStart, now, windowStart, now).Scan(&readThrough).Error; err != nil {
		s.logger.Warn("popularity scorer: read-through failed", zap.Error(err))
	} else {
		for _, r := range readThrough {
			sig := signals[r.BookID]
			if sig == nil {
				sig = &bookSignals{bookID: r.BookID}
				signals[r.BookID] = sig
			}
			sig.readThroughRate = computeReadThroughRate(r.Started, r.Completed)
		}
	}

	// 6. Fetch velocity (split window in half).
	midpoint := windowStart.Add(time.Duration(durationHours/2) * time.Hour)
	var velocity []velocityRow
	velocityTypes := []string{
		"book.liked", "book.bookmarked", "chapter.read",
		"chapter.upvoted", "book.comment_created", "chapter.comment_created",
	}
	if err := s.db.WithContext(ctx).Raw(`
SELECT book_id,
  SUM(CASE WHEN created_at <= ? THEN 1 ELSE 0 END) AS first_half,
  SUM(CASE WHEN created_at > ? THEN 1 ELSE 0 END) AS last_half
FROM book_events
WHERE created_at > ? AND created_at <= ?
  AND bot_score <= ? AND book_id != ''
  AND type IN ?
GROUP BY book_id
`, midpoint, midpoint, windowStart, now, botScoreThreshold, velocityTypes).Scan(&velocity).Error; err != nil {
		s.logger.Warn("popularity scorer: velocity failed", zap.Error(err))
	} else {
		for _, r := range velocity {
			sig := signals[r.BookID]
			if sig == nil {
				sig = &bookSignals{bookID: r.BookID}
				signals[r.BookID] = sig
			}
			sig.velocity = computeVelocity(r.FirstHalf, r.LastHalf)
		}
	}

	// 7. Compute Bayesian rating per book using cached globalAvg.
	if s.bookStats != nil {
		for bookID, sig := range signals {
			bs, err := s.bookStats.Get(ctx, bookID)
			if err != nil {
				continue
			}
			sig.bayesianRating = computeBayesianRating(bs.RatingSum, bs.RatingCount, globalAvg)
		}
	}

	return signals, nil
}

// fetchAllTimeSignals fetches signals for the "all" window using
// book_statistics counters directly (fast path — no event scan needed).
func (s *Scorer) fetchAllTimeSignals(ctx context.Context, globalAvg float64) (map[string]*bookSignals, error) {
	if s.bookStats == nil {
		return nil, fmt.Errorf("popularity: bookStats repo required for all-time window")
	}

	var rows []statRow
	if err := s.db.WithContext(ctx).Raw(`
SELECT book_id, like_count, follower_count, unique_reader_count,
       total_chapter_reads, chapter_upvote_count, chapter_comment_count,
       comment_count, bookmark_count, rating_count, rating_sum
FROM book_statistics
`).Scan(&rows).Error; err != nil {
		return nil, fmt.Errorf("fetch book_statistics: %w", err)
	}

	signals := make(map[string]*bookSignals, len(rows))
	for _, r := range rows {
		sig := &bookSignals{
			bookID:           r.BookID,
			likesDecayed:     float64(r.LikeCount),
			followsDecayed:   float64(r.FollowerCount),
			uniqueReaders:    r.UniqueReaderCount,
			chapterReadsDec:  float64(r.TotalChapterReads),
			upvotesDecayed:   float64(r.ChapterUpvoteCount),
			commentsDecayed:  float64(r.ChapterCommentCount + r.CommentCount),
			bookmarksDecayed: float64(r.BookmarkCount),
			bayesianRating:   computeBayesianRating(r.RatingSum, r.RatingCount, globalAvg),
			velocity:         0,
			eventsCount: int(r.LikeCount + r.FollowerCount + r.UniqueReaderCount +
				r.TotalChapterReads + r.ChapterUpvoteCount + r.ChapterCommentCount +
				r.CommentCount + r.BookmarkCount),
		}
		signals[r.BookID] = sig
	}

	var avgProgress []avgProgressRow
	if err := s.db.WithContext(ctx).Raw(`
SELECT book_id, AVG(progress) AS avg_progress
FROM chapter_reading_progress
WHERE book_id != ''
GROUP BY book_id
`).Scan(&avgProgress).Error; err != nil {
		s.logger.Warn("popularity scorer: all-time avg progress failed", zap.Error(err))
	} else {
		for _, r := range avgProgress {
			if sig, ok := signals[r.BookID]; ok {
				sig.avgProgress = r.AvgProgress
			}
		}
	}

	var readThrough []readThroughRow
	if err := s.db.WithContext(ctx).Raw(`
WITH chapter_bounds AS (
  SELECT book_id, MIN("order") AS min_order, MAX("order") AS max_order
  FROM chapters GROUP BY book_id
),
first_last AS (
  SELECT cb.book_id,
    (SELECT id FROM chapters WHERE book_id = cb.book_id AND "order" = cb.min_order LIMIT 1) AS first_chapter_id,
    (SELECT id FROM chapters WHERE book_id = cb.book_id AND "order" = cb.max_order LIMIT 1) AS last_chapter_id
  FROM chapter_bounds cb
)
SELECT fl.book_id,
  (SELECT COUNT(DISTINCT user_id) FROM chapter_reading_progress
   WHERE chapter_id = fl.first_chapter_id) AS started,
  (SELECT COUNT(DISTINCT user_id) FROM chapter_reading_progress
   WHERE chapter_id = fl.last_chapter_id AND completed_at IS NOT NULL) AS completed
FROM first_last fl
WHERE fl.first_chapter_id IS NOT NULL AND fl.last_chapter_id IS NOT NULL
`).Scan(&readThrough).Error; err != nil {
		s.logger.Warn("popularity scorer: all-time read-through failed", zap.Error(err))
	} else {
		for _, r := range readThrough {
			if sig, ok := signals[r.BookID]; ok {
				sig.readThroughRate = computeReadThroughRate(r.Started, r.Completed)
			}
		}
	}

	return signals, nil
}
