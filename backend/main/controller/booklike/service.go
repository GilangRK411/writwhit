// Package booklike — service.go hosts the business logic. Like/unlike writes
// to PostgreSQL (the book_likes table + the denormalized LikeCount column on
// the Book model via an injected adjuster).
package booklike

import (
	"context"
	"net/http"

	"go.uber.org/zap"

	"github.com/writwhit/backend/main/logger"
	"github.com/writwhit/backend/main/utils"
)

// LikeCountAdjuster atomically adjusts the denormalized like_count column on
// the Book by delta.
type LikeCountAdjuster interface {
	AdjustBookLikeCount(ctx context.Context, bookID string, delta int) error
}

// Service is the book-like business-logic layer.
type Service struct {
	repo     Repository
	adjuster LikeCountAdjuster // optional
	logger   *zap.Logger
}

// NewService wires the service.
func NewService(repo Repository, adjuster LikeCountAdjuster, log *zap.Logger) *Service {
	if log == nil {
		log = logger.L
	}
	return &Service{repo: repo, adjuster: adjuster, logger: log}
}

// SetAdjuster wires the like-count adjuster.
func (s *Service) SetAdjuster(a LikeCountAdjuster) *Service {
	s.adjuster = a
	return s
}

// Like creates a like from userID on bookID. Idempotent.
func (s *Service) Like(ctx context.Context, userID, bookID string) (bool, error) {
	l := &BookLike{UserID: userID, BookID: bookID}
	if err := s.repo.Create(ctx, l); err != nil {
		if isAppConflict(err) {
			return false, nil
		}
		return false, err
	}
	if s.adjuster != nil {
		if err := s.adjuster.AdjustBookLikeCount(ctx, bookID, 1); err != nil {
			s.logger.Warn("Like: adjust like_count failed",
				zap.String("book_id", bookID), zap.Error(err))
		}
	}
	return true, nil
}

// Unlike removes the like. Idempotent.
func (s *Service) Unlike(ctx context.Context, userID, bookID string) (bool, error) {
	exists, err := s.repo.Exists(ctx, userID, bookID)
	if err != nil {
		return false, err
	}
	if !exists {
		return false, nil
	}
	if err := s.repo.Delete(ctx, userID, bookID); err != nil {
		return false, err
	}
	if s.adjuster != nil {
		if err := s.adjuster.AdjustBookLikeCount(ctx, bookID, -1); err != nil {
			s.logger.Warn("Unlike: adjust like_count failed",
				zap.String("book_id", bookID), zap.Error(err))
		}
	}
	return true, nil
}

// HasLiked reports whether userID has liked bookID.
func (s *Service) HasLiked(ctx context.Context, userID, bookID string) (bool, error) {
	return s.repo.Exists(ctx, userID, bookID)
}

// Count returns the like count for bookID.
func (s *Service) Count(ctx context.Context, bookID string) (int64, error) {
	return s.repo.Count(ctx, bookID)
}

// DeleteAllForUser removes every book like by userID (account deletion).
func (s *Service) DeleteAllForUser(ctx context.Context, userID string) error {
	return s.repo.DeleteAllForUser(ctx, userID)
}

// DeleteAllForBook removes every book like on bookID (book deletion).
func (s *Service) DeleteAllForBook(ctx context.Context, bookID string) error {
	return s.repo.DeleteAllForBook(ctx, bookID)
}

func isAppConflict(err error) bool {
	if ae, ok := utils.IsAppError(err); ok {
		return ae.Code == http.StatusConflict
	}
	return false
}
