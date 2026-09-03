// Package rating — service.go hosts the business logic. Upsert writes to
// the ratings table AND dispatches book.rated / book.rating_deleted events.
// The event aggregator (event/handlers/aggregator.go) is the SINGLE source
// of truth for the rating_count + rating_sum counters on book_statistics —
// the service does NOT update the counters directly. This avoids the
// double-count bug that occurred when both an adjuster AND the aggregator
// updated the counters for the same action.
package rating

import (
	"context"
	"net/http"

	"go.uber.org/zap"

	"github.com/writwhit/backend/main/event"
	"github.com/writwhit/backend/main/logger"
	"github.com/writwhit/backend/main/utils"
)

// Service is the rating-domain business-logic layer.
type Service struct {
	repo      Repository
	publisher *event.Publisher // optional (nil = events not dispatched)
	logger    *zap.Logger
}

// NewService wires the service. The event publisher is optional — wire it
// via SetEventPublisher so the aggregator updates book_statistics.rating_count
// + rating_sum in response to book.rated / book.rating_deleted events.
func NewService(repo Repository, log *zap.Logger) *Service {
	if log == nil {
		log = logger.L
	}
	return &Service{repo: repo, logger: log}
}

// SetEventPublisher wires the event publisher used to dispatch book.rated /
// book.rating_deleted events. The aggregator updates the denormalised
// rating_count + rating_sum counters on book_statistics in response. When
// nil, the service does not dispatch events — the counters will NOT be
// updated (use StatsByBook for the accurate COUNT(*) + SUM(*) from the
// ratings table).
func (s *Service) SetEventPublisher(p *event.Publisher) *Service {
	s.publisher = p
	return s
}

// Rate sets or updates the rating from userID on bookID. Returns true when a
// new rating was created, false when an existing rating was updated.
func (s *Service) Rate(ctx context.Context, userID, bookID string, score int) (bool, error) {
	if score < MinScore || score > MaxScore {
		return false, utils.New(http.StatusBadRequest, "score must be between 1 and 5")
	}
	rt := &Rating{UserID: userID, BookID: bookID, Score: score}
	created, prevScore, err := s.repo.Upsert(ctx, rt)
	if err != nil {
		return false, err
	}
	if s.publisher != nil {
		s.publisher.PublishBookRated(ctx, userID, bookID, score, created, prevScore)
	}
	return created, nil
}

// GetMyRating loads the rating from userID on bookID. Returns score=0 + 404
// when the user hasn't rated the book.
func (s *Service) GetMyRating(ctx context.Context, userID, bookID string) (int, error) {
	rt, err := s.repo.FindByUserAndBook(ctx, userID, bookID)
	if err != nil {
		return 0, err
	}
	return rt.Score, nil
}

// GetBookStats returns (count, average) for bookID. average is 0 when no
// ratings exist.
func (s *Service) GetBookStats(ctx context.Context, bookID string) (count int64, average float64, err error) {
	count, sum, err := s.repo.StatsByBook(ctx, bookID)
	if err != nil {
		return 0, 0, err
	}
	if count == 0 {
		return 0, 0, nil
	}
	return count, float64(sum) / float64(count), nil
}

// DeleteRating removes the rating from userID on bookID. Idempotent — returns
// false when no rating existed.
func (s *Service) DeleteRating(ctx context.Context, userID, bookID string) (bool, error) {
	existed, prevScore, err := s.repo.DeleteByUserAndBook(ctx, userID, bookID)
	if err != nil {
		return false, err
	}
	if existed && s.publisher != nil {
		s.publisher.PublishBookRatingDeleted(ctx, userID, bookID, prevScore)
	}
	return existed, nil
}

// DeleteAllForUser removes every rating by userID (used on account deletion).
// Returns the list of (bookID, score) pairs affected.
func (s *Service) DeleteAllForUser(ctx context.Context, userID string) ([]BookScore, error) {
	return s.repo.DeleteAllForUser(ctx, userID)
}

// DeleteAllForBook removes every rating on bookID (used when a book is
// deleted).
func (s *Service) DeleteAllForBook(ctx context.Context, bookID string) error {
	return s.repo.DeleteAllForBook(ctx, bookID)
}
