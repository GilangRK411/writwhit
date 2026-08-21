// Package chapterupvote — service.go hosts the business logic. Upvote/RemoveUpvote
// writes to PostgreSQL (the chapter_upvotes table + the denormalized UpvoteCount
// column on the Chapter model via an injected adjuster).
package chapterupvote

import (
	"context"
	"net/http"

	"go.uber.org/zap"

	"github.com/writwhit/backend/main/logger"
	"github.com/writwhit/backend/main/utils"
)

// UpvoteCountAdjuster atomically adjusts the denormalized upvote_count column on
// the Chapter by delta.
type UpvoteCountAdjuster interface {
	AdjustChapterUpvoteCount(ctx context.Context, chapterID string, delta int) error
}

// Service is the chapter-upvote business-logic layer.
type Service struct {
	repo     Repository
	adjuster UpvoteCountAdjuster // optional
	logger   *zap.Logger
}

// NewService wires the service.
func NewService(repo Repository, adjuster UpvoteCountAdjuster, log *zap.Logger) *Service {
	if log == nil {
		log = logger.L
	}
	return &Service{repo: repo, adjuster: adjuster, logger: log}
}

// SetAdjuster wires the upvote-count adjuster.
func (s *Service) SetAdjuster(a UpvoteCountAdjuster) *Service {
	s.adjuster = a
	return s
}

// Upvote creates an upvote from userID on chapterID. Idempotent.
func (s *Service) Upvote(ctx context.Context, userID, chapterID string) (bool, error) {
	l := &ChapterUpvote{UserID: userID, ChapterID: chapterID}
	if err := s.repo.Create(ctx, l); err != nil {
		if isAppConflict(err) {
			return false, nil
		}
		return false, err
	}
	if s.adjuster != nil {
		if err := s.adjuster.AdjustChapterUpvoteCount(ctx, chapterID, 1); err != nil {
			s.logger.Warn("Upvote: adjust upvote_count failed",
				zap.String("chapter_id", chapterID), zap.Error(err))
		}
	}
	return true, nil
}

// RemoveUpvote removes the upvote. Idempotent.
func (s *Service) RemoveUpvote(ctx context.Context, userID, chapterID string) (bool, error) {
	exists, err := s.repo.Exists(ctx, userID, chapterID)
	if err != nil {
		return false, err
	}
	if !exists {
		return false, nil
	}
	if err := s.repo.Delete(ctx, userID, chapterID); err != nil {
		return false, err
	}
	if s.adjuster != nil {
		if err := s.adjuster.AdjustChapterUpvoteCount(ctx, chapterID, -1); err != nil {
			s.logger.Warn("RemoveUpvote: adjust upvote_count failed",
				zap.String("chapter_id", chapterID), zap.Error(err))
		}
	}
	return true, nil
}

// HasUpvoted reports whether userID has upvoted chapterID.
func (s *Service) HasUpvoted(ctx context.Context, userID, chapterID string) (bool, error) {
	return s.repo.Exists(ctx, userID, chapterID)
}

// Count returns the upvote count for chapterID.
func (s *Service) CountUpvotes(ctx context.Context, chapterID string) (int64, error) {
	return s.repo.Count(ctx, chapterID)
}

// DeleteAllForUser removes every chapter upvote by userID (account deletion).
func (s *Service) DeleteAllForUser(ctx context.Context, userID string) error {
	return s.repo.DeleteAllForUser(ctx, userID)
}

// DeleteAllForChapter removes every chapter upvote on chapterID (chapter deletion).
func (s *Service) DeleteAllForChapter(ctx context.Context, chapterID string) error {
	return s.repo.DeleteAllForChapter(ctx, chapterID)
}

func isAppConflict(err error) bool {
	if ae, ok := utils.IsAppError(err); ok {
		return ae.Code == http.StatusConflict
	}
	return false
}
