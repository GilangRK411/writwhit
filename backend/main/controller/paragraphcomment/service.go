// Package paragraphcomment — service.go hosts the business logic for paragraph
// comments. Create/delete operations adjust the denormalized comment_count
// column on the Paragraph model via an injected adjuster.
package paragraphcomment

import (
	"context"

	"go.uber.org/zap"

	"github.com/writwhit/backend/main/logger"
	"github.com/writwhit/backend/main/utils"
)

// CommentCountAdjuster atomically adjusts the denormalized comment_count
// column on the Paragraph model.
type CommentCountAdjuster interface {
	AdjustParagraphCommentCount(ctx context.Context, paragraphID string, delta int) error
}

// Service is the paragraph-comment business-logic layer.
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

// CreateComment creates a new comment from userID on paragraphID.
func (s *Service) CreateComment(ctx context.Context, userID, paragraphID, content string) (*ParagraphComment, error) {
	c := &ParagraphComment{UserID: userID, ParagraphID: paragraphID, Content: content}
	if err := s.repo.Create(ctx, c); err != nil {
		return nil, err
	}
	if s.adjuster != nil {
		if err := s.adjuster.AdjustParagraphCommentCount(ctx, paragraphID, 1); err != nil {
			s.logger.Warn("CreateComment: adjust comment_count failed",
				zap.String("paragraph_id", paragraphID), zap.Error(err))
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
		if err := s.adjuster.AdjustParagraphCommentCount(ctx, comment.ParagraphID, -1); err != nil {
			s.logger.Warn("DeleteComment: adjust comment_count failed",
				zap.String("paragraph_id", comment.ParagraphID), zap.Error(err))
		}
	}
	return nil
}

// ListByParagraph returns comments for paragraphID, paginated and ordered by created_at DESC.
func (s *Service) ListByParagraph(ctx context.Context, paragraphID string, page, pageSize int) ([]ParagraphComment, int64, error) {
	return s.repo.ListByParagraph(ctx, paragraphID, page, pageSize)
}

// CountByParagraph returns the comment count for paragraphID.
func (s *Service) CountByParagraph(ctx context.Context, paragraphID string) (int64, error) {
	return s.repo.CountByParagraph(ctx, paragraphID)
}

// DeleteAllForUser removes every comment by userID (account deletion).
func (s *Service) DeleteAllForUser(ctx context.Context, userID string) error {
	return s.repo.DeleteAllForUser(ctx, userID)
}

// DeleteAllForParagraph removes every comment on paragraphID (paragraph deletion).
func (s *Service) DeleteAllForParagraph(ctx context.Context, paragraphID string) error {
	return s.repo.DeleteAllForParagraph(ctx, paragraphID)
}
