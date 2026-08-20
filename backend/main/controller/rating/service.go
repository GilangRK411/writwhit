// Package rating — service.go hosts the business logic. Upsert writes to
// PostgreSQL (the ratings table + the denormalized rating_count + rating_sum
// on the Book model via an injected adjuster). Each user rates each book at
// most once — re-rating updates the existing row and adjusts the denormalized
// sum by the delta (newScore - oldScore).
package rating

import (
	"context"
	"net/http"

	"go.uber.org/zap"

	"github.com/writwhit/backend/main/logger"
	"github.com/writwhit/backend/main/utils"
)

// RatingAdjuster atomically adjusts the denormalized rating_count +
// rating_sum columns on the Book model. Implemented by the wiring layer over
// book.Repository.
type RatingAdjuster interface {
	// AdjustBookRating adjusts bookID's rating_count by countDelta (+1 / -1)
	// and rating_sum by sumDelta (any integer — positive on insert, delta
	// on update, negative on delete).
	AdjustBookRating(ctx context.Context, bookID string, countDelta int, sumDelta int) error
}

// Service is the rating-domain business-logic layer.
type Service struct {
	repo     Repository
	adjuster RatingAdjuster // optional (nil = denormalized count not maintained)
	logger   *zap.Logger
}

// NewService wires the service. adjuster may be nil (denormalized rating_count
// + rating_sum on Book will not be maintained — use StatsByBook for the
// accurate COUNT(*) + SUM(*)).
func NewService(repo Repository, adjuster RatingAdjuster, log *zap.Logger) *Service {
	if log == nil {
		log = logger.L
	}
	return &Service{repo: repo, adjuster: adjuster, logger: log}
}

// SetAdjuster wires the rating-count adjuster (used when the wiring layer
// constructs the service first, then attaches the adjuster after the book
// repo is available).
func (s *Service) SetAdjuster(a RatingAdjuster) *Service {
	s.adjuster = a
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
	if s.adjuster != nil {
		var countDelta, sumDelta int
		if created {
			countDelta = 1
			sumDelta = score
		} else {
			countDelta = 0 // count unchanged on update
			sumDelta = score - prevScore
		}
		if err := s.adjuster.AdjustBookRating(ctx, bookID, countDelta, sumDelta); err != nil {
			s.logger.Warn("Rate: adjust denormalized rating failed",
				zap.String("book_id", bookID), zap.Error(err))
		}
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
	if existed && s.adjuster != nil {
		// count -1, sum -prevScore.
		if err := s.adjuster.AdjustBookRating(ctx, bookID, -1, -prevScore); err != nil {
			s.logger.Warn("DeleteRating: adjust denormalized rating failed",
				zap.String("book_id", bookID), zap.Error(err))
		}
	}
	return existed, nil
}

// DeleteAllForUser removes every rating by userID (used on account deletion).
// Returns the list of (bookID, score) pairs affected so the caller can adjust
// the denormalized sums (the wiring layer does this in a best-effort loop).
func (s *Service) DeleteAllForUser(ctx context.Context, userID string) ([]BookScore, error) {
	return s.repo.DeleteAllForUser(ctx, userID)
}

// DeleteAllForBook removes every rating on bookID (used when a book is
// deleted). The denormalized rating_count + rating_sum on the book doesn't
// need adjusting because the book row is being deleted.
func (s *Service) DeleteAllForBook(ctx context.Context, bookID string) error {
	return s.repo.DeleteAllForBook(ctx, bookID)
}
