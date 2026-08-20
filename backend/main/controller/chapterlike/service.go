// Package chapterlike — service.go hosts the business logic. Like/unlike
// writes to PostgreSQL (the chapter_likes table + the denormalized LikeCount
// column on the Chapter model via an injected adjuster).
package chapterlike

import (
	"context"
	"net/http"

	"go.uber.org/zap"

	"github.com/writwhit/backend/main/logger"
	"github.com/writwhit/backend/main/utils"
)

// LikeCountAdjuster atomically adjusts the denormalized like_count column on
// the Chapter by delta.
type LikeCountAdjuster interface {
	AdjustChapterLikeCount(ctx context.Context, chapterID string, delta int) error
}

// Service is the chapter-like business-logic layer.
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

// Like creates a like from userID on chapterID. Idempotent.
func (s *Service) Like(ctx context.Context, userID, chapterID string) (bool, error) {
	l := &ChapterLike{UserID: userID, ChapterID: chapterID}
	if err := s.repo.Create(ctx, l); err != nil {
		if isAppConflict(err) {
			return false, nil
		}
		return false, err
	}
	if s.adjuster != nil {
		if err := s.adjuster.AdjustChapterLikeCount(ctx, chapterID, 1); err != nil {
			s.logger.Warn("Like: adjust like_count failed",
				zap.String("chapter_id", chapterID), zap.Error(err))
		}
	}
	return true, nil
}

// Unlike removes the like. Idempotent.
func (s *Service) Unlike(ctx context.Context, userID, chapterID string) (bool, error) {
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
		if err := s.adjuster.AdjustChapterLikeCount(ctx, chapterID, -1); err != nil {
			s.logger.Warn("Unlike: adjust like_count failed",
				zap.String("chapter_id", chapterID), zap.Error(err))
		}
	}
	return true, nil
}

// HasLiked reports whether userID has liked chapterID.
func (s *Service) HasLiked(ctx context.Context, userID, chapterID string) (bool, error) {
	return s.repo.Exists(ctx, userID, chapterID)
}

// Count returns the like count for chapterID.
func (s *Service) Count(ctx context.Context, chapterID string) (int64, error) {
	return s.repo.Count(ctx, chapterID)
}

// DeleteAllForUser removes every chapter like by userID (account deletion).
func (s *Service) DeleteAllForUser(ctx context.Context, userID string) error {
	return s.repo.DeleteAllForUser(ctx, userID)
}

// DeleteAllForChapter removes every chapter like on chapterID (chapter deletion).
func (s *Service) DeleteAllForChapter(ctx context.Context, chapterID string) error {
	return s.repo.DeleteAllForChapter(ctx, chapterID)
}

func isAppConflict(err error) bool {
	if ae, ok := utils.IsAppError(err); ok {
		return ae.Code == http.StatusConflict
	}
	return false
}
