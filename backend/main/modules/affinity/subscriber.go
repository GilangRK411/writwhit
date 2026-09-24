// Package affinity — subscriber.go: event bus subscribers that bump user
// affinity based on engagement events.
//
// Subscribed events (registered via RegisterAll on the event bus):
//	book.liked          → +1.0  per tag/category of the book
//	book.unliked        → -1.0
//	book.bookmarked     → +2.0  (intent lebih kuat dari like)
//	book.unbookmarked   → -2.0
//	book.rated          → +3.0 if score ≥ 4, -2.0 if score ≤ 2, else 0
//	book.rating_deleted → reverse of the deleted rating's score
//	chapter.read        → +0.5 (first read only — is_first_read=true)
//
// The subscriber resolves book_id → tag_ids + category_ids via the
// book_pivot_tags / book_pivot_categories junction tables, then atomic
// increments the affinity column for each.
//
// BotScore de-weighting: events with BotScore > 0.7 are skipped (same threshold
// as the popularity aggregator) so bot farms can't inflate a user's affinity
// for their target tags.
package affinity

import (
	"context"

	"go.uber.org/zap"

	"github.com/writwhit/backend/main/database"
	"github.com/writwhit/backend/main/event"
	"github.com/writwhit/backend/main/logger"
)

// Affinity weights — tunable. Positive = boost, negative = suppress.
const (
	wLike       = 1.0
	wUnlike     = -1.0
	wBookmark   = 2.0
	wUnbookmark = -2.0
	wRateHigh   = 3.0 
	wRateLow    = -2.0
	wRatingMid  = 0.0
	wRead       = 0.5
)

// botScoreThreshold mirrors the aggregator's threshold. Events above this
// are skipped to prevent bot-driven affinity manipulation.
const botScoreThreshold = 0.7

// Subscriber is the event bus consumer that bumps affinity.
type Subscriber struct {
	repo   Repository
	db     interface{}
	logger *zap.Logger
}

// NewSubscriber builds a Subscriber. db is the gorm.DB used for junction
// table queries (book_pivot_tags, book_pivot_categories).
func NewSubscriber(repo Repository, db interface{}, log *zap.Logger) *Subscriber {
	if log == nil {
		log = logger.L
	}
	return &Subscriber{repo: repo, db: db, logger: log}
}

// RegisterAll wires the subscriber to the event bus for all engagement events.
// Call once during bootstrap (in BuildHandlers).
func (s *Subscriber) RegisterAll(bus *event.Bus) *Subscriber {
	if s == nil || bus == nil {
		return s
	}
	bus.Subscribe(event.BookLiked, s.handleLiked)
	bus.Subscribe(event.BookUnliked, s.handleUnliked)
	bus.Subscribe(event.BookBookmarked, s.handleBookmarked)
	bus.Subscribe(event.BookUnbookmarked, s.handleUnbookmarked)
	bus.Subscribe(event.BookRated, s.handleRated)
	bus.Subscribe(event.BookRatingDeleted, s.handleRatingDeleted)
	bus.Subscribe(event.ChapterRead, s.handleChapterRead)
	return s
}

// --- Per-type handlers ---

func (s *Subscriber) handleLiked(ctx context.Context, e *event.Event) error {
	return s.bump(ctx, e, wLike)
}

func (s *Subscriber) handleUnliked(ctx context.Context, e *event.Event) error {
	return s.bump(ctx, e, wUnlike)
}

func (s *Subscriber) handleBookmarked(ctx context.Context, e *event.Event) error {
	return s.bump(ctx, e, wBookmark)
}

func (s *Subscriber) handleUnbookmarked(ctx context.Context, e *event.Event) error {
	return s.bump(ctx, e, wUnbookmark)
}

// handleRated bumps affinity based on the rating score. High scores (≥4)
// boost, low scores (≤2) suppress, mid scores (3) are neutral.
func (s *Subscriber) handleRated(ctx context.Context, e *event.Event) error {
	if !shouldTrack(e) {
		return nil
	}
	score, _ := e.Metadata["score"].(int)
	var delta float64
	switch {
	case score >= 4:
		delta = wRateHigh
	case score <= 2:
		delta = wRateLow
	default:
		return nil
	}
	return s.bump(ctx, e, delta)
}

// handleRatingDeleted reverses the affinity effect of the deleted rating.
// The metadata carries the score that was removed.
func (s *Subscriber) handleRatingDeleted(ctx context.Context, e *event.Event) error {
	if !shouldTrack(e) {
		return nil
	}
	score, _ := e.Metadata["score"].(int)
	var delta float64
	switch {
	case score >= 4:
		delta = -wRateHigh
	case score <= 2:
		delta = -wRateLow
	default:
		return nil
	}
	return s.bump(ctx, e, delta)
}

// handleChapterRead bumps affinity only on first read (is_first_read=true).
// Re-reads don't bump — avoid double counting when a user revisits a chapter.
func (s *Subscriber) handleChapterRead(ctx context.Context, e *event.Event) error {
	if !shouldTrack(e) {
		return nil
	}
	isFirst, _ := e.Metadata["is_first_read"].(bool)
	if !isFirst {
		return nil
	}
	return s.bump(ctx, e, wRead)
}

// --- Core bump logic ---

// bump resolves the book's tags + categories from the junction tables, then
// atomically increments the user's affinity for each by delta.
func (s *Subscriber) bump(ctx context.Context, e *event.Event, delta float64) error {
	if !shouldTrack(e) || e.UserID == "" || e.BookID == "" {
		return nil
	}
	tagIDs, catIDs := s.fetchBookTagsAndCategories(ctx, e.BookID)
	if len(tagIDs) == 0 && len(catIDs) == 0 {
		return nil
	}
	if len(tagIDs) > 0 {
		if err := s.repo.IncrementTags(ctx, e.UserID, tagIDs, delta); err != nil {
			s.logger.Warn("affinity: increment tags failed",
				zap.String("user_id", e.UserID),
				zap.String("book_id", e.BookID),
				zap.Float64("delta", delta),
				zap.Error(err))
			return err
		}
	}
	if len(catIDs) > 0 {
		if err := s.repo.IncrementCategories(ctx, e.UserID, catIDs, delta); err != nil {
			s.logger.Warn("affinity: increment categories failed",
				zap.String("user_id", e.UserID),
				zap.String("book_id", e.BookID),
				zap.Float64("delta", delta),
				zap.Error(err))
			return err
		}
	}
	return nil
}

// fetchBookTagsAndCategories queries the junction tables for the book's tag
// IDs + category IDs in 2 batched queries. Returns empty slices if the book
// has no tags/categories.
func (s *Subscriber) fetchBookTagsAndCategories(ctx context.Context, bookID string) (tagIDs []string, catIDs []string) {
	db := database.GetDB()

	var tags []struct {
		TagID string `gorm:"column:tag_id"`
	}
	if err := db.WithContext(ctx).
		Table("book_pivot_tags").
		Select("tag_id").
		Where("book_id = ?", bookID).
		Find(&tags).Error; err != nil {
		s.logger.Warn("affinity: fetch book tags failed",
			zap.String("book_id", bookID), zap.Error(err))
	} else {
		for _, t := range tags {
			tagIDs = append(tagIDs, t.TagID)
		}
	}

	var cats []struct {
		CategoryID string `gorm:"column:category_id"`
	}
	if err := db.WithContext(ctx).
		Table("book_pivot_categories").
		Select("category_id").
		Where("book_id = ?", bookID).
		Find(&cats).Error; err != nil {
		s.logger.Warn("affinity: fetch book categories failed",
			zap.String("book_id", bookID), zap.Error(err))
	} else {
		for _, c := range cats {
			catIDs = append(catIDs, c.CategoryID)
		}
	}
	return tagIDs, catIDs
}

// shouldTrack reports whether the event should affect affinity. Skips events
// without a user context (e.g. user.followed) and events from suspected bots.
func shouldTrack(e *event.Event) bool {
	if e == nil || e.UserID == "" || e.BookID == "" {
		return false
	}
	return e.BotScore <= botScoreThreshold
}
