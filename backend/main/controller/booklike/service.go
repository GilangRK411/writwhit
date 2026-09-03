// Package booklike — service.go hosts the business logic. Like/unlike writes
// to the book_likes table AND dispatches book.liked / book.unliked events.
// The event aggregator (event/handlers/aggregator.go) is the SINGLE source
// of truth for the like_count counter on book_statistics — the service does
// NOT update the counter directly. This avoids the double-count bug that
// occurred when both an adjuster AND the aggregator updated the counter for
// the same action.
package booklike

import (
	"context"
	"net/http"

	"go.uber.org/zap"

	"github.com/writwhit/backend/main/event"
	"github.com/writwhit/backend/main/logger"
	"github.com/writwhit/backend/main/utils"
)

// Service is the book-like business-logic layer.
type Service struct {
	repo      Repository
	publisher *event.Publisher 
	logger    *zap.Logger
}

func NewService(repo Repository, log *zap.Logger) *Service {
	if log == nil {
		log = logger.L
	}
	return &Service{repo: repo, logger: log}
}

// SetEventPublisher wires the event publisher used to dispatch book.liked /
// book.unliked events.
func (s *Service) SetEventPublisher(p *event.Publisher) *Service {
	s.publisher = p
	return s
}

// Like creates a like from userID on bookID.
func (s *Service) Like(ctx context.Context, userID, bookID string) (bool, error) {
	l := &BookLike{UserID: userID, BookID: bookID}
	if err := s.repo.Create(ctx, l); err != nil {
		if isAppConflict(err) {
			return false, nil
		}
		return false, err
	}
	if s.publisher != nil {
		s.publisher.PublishBookLiked(ctx, userID, bookID)
	}
	return true, nil
}

// Unlike removes the like.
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
	if s.publisher != nil {
		s.publisher.PublishBookUnliked(ctx, userID, bookID)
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