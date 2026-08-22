// Package bookcomment — service.go hosts the business logic for book
// comments. Create/delete operations adjust the denormalized comment_count
// column on the Book model via an injected adjuster.
package bookcomment

import (
	"context"

	"go.uber.org/zap"

	"github.com/writwhit/backend/main/logger"
	"github.com/writwhit/backend/main/utils"
)

// CommentCountAdjuster atomically adjusts the denormalized comment_count
// column on the Book model.
type CommentCountAdjuster interface {
	AdjustBookCommentCount(ctx context.Context, bookID string, delta int) error
}

// Service is the book-comment business-logic layer.
type Service struct {
	repo     Repository
	adjuster CommentCountAdjuster // optional
	logger   *zap.Logger
}

// NewService wires the service.
func NewService(repo Repository, adjuster CommentCountAdjuster, log *zap.Logger) *Service {
	if log == nil {
		log = logger.L
	}
	return &Service{repo: repo, adjuster: adjuster, logger: log}
}

// SetAdjuster wires the comment-count adjuster.
func (s *Service) SetAdjuster(a CommentCountAdjuster) *Service {
	s.adjuster = a
	return s
}

// CreateComment creates a new comment from userID on bookID.
func (s *Service) CreateComment(ctx context.Context, userID, bookID, content string) (*BookComment, error) {
	c := &BookComment{UserID: userID, BookID: bookID, Content: content}
	if err := s.repo.Create(ctx, c); err != nil {
		return nil, err
	}
	if s.adjuster != nil {
		if err := s.adjuster.AdjustBookCommentCount(ctx, bookID, 1); err != nil {
			s.logger.Warn("CreateComment: adjust comment_count failed",
				zap.String("book_id", bookID), zap.Error(err))
		}
	}
	return c, nil
}

// DeleteComment removes a comment by commentID, but only if it belongs to
// userID. Returns utils.ErrNotFound if the comment does not exist, or
// utils.ErrForbidden if the comment belongs to another user.
func (s *Service) DeleteComment(ctx context.Context, userID, commentID string) error {
	comment, err := s.repo.FindByID(ctx, commentID)
	if err != nil {
		return err
	}
	if comment.UserID != userID {
		return utils.ErrForbidden
	}
	if err := s.repo.Delete(ctx, commentID); err != nil {
		return err
	}
	if s.adjuster != nil {
		if err := s.adjuster.AdjustBookCommentCount(ctx, comment.BookID, -1); err != nil {
			s.logger.Warn("DeleteComment: adjust comment_count failed",
				zap.String("book_id", comment.BookID), zap.Error(err))
		}
	}
	return nil
}

// ListByBook returns comments for bookID, paginated and ordered by created_at DESC.
func (s *Service) ListByBook(ctx context.Context, bookID string, page, pageSize int) ([]BookComment, int64, error) {
	return s.repo.ListByBook(ctx, bookID, page, pageSize)
}

// CountByBook returns the comment count for bookID.
func (s *Service) CountByBook(ctx context.Context, bookID string) (int64, error) {
	return s.repo.CountByBook(ctx, bookID)
}

// DeleteAllForUser removes every comment by userID (account deletion).
func (s *Service) DeleteAllForUser(ctx context.Context, userID string) error {
	return s.repo.DeleteAllForUser(ctx, userID)
}

// DeleteAllForBook removes every comment on bookID (book deletion).
func (s *Service) DeleteAllForBook(ctx context.Context, bookID string) error {
	return s.repo.DeleteAllForBook(ctx, bookID)
}
