// Package commentlike — service.go hosts the business logic. Like/unlike
// writes to PostgreSQL (the comment_likes table + the denormalized
// like_count column on the relevant comment model via an injected adjuster).
// A single Service handles all three comment types (book, chapter, paragraph)
// distinguished by the commentType parameter.
package commentlike

import (
        "context"
        "net/http"

        "go.uber.org/zap"

        "github.com/writwhit/backend/main/logger"
        "github.com/writwhit/backend/main/utils"
)

// LikeCountAdjuster atomically adjusts the denormalized like_count column on
// the appropriate comment table by delta. The commentType parameter selects
// which table to update (book → book_comments, chapter → chapter_comments,
// paragraph → paragraph_comments).
type LikeCountAdjuster interface {
        AdjustCommentLikeCount(ctx context.Context, commentType string, commentID string, delta int) error
}

// Service is the comment-like business-logic layer.
type Service struct {
        repo     Repository
        adjuster LikeCountAdjuster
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

// Like creates a like from userID on commentID of the given commentType. Idempotent.
func (s *Service) Like(ctx context.Context, commentType, userID, commentID string) (bool, error) {
        if !isValidType(commentType) {
                return false, utils.ErrBadRequest
        }
        l := &CommentLike{UserID: userID, CommentType: commentType, CommentID: commentID}
        if err := s.repo.Create(ctx, l); err != nil {
                if isAppConflict(err) {
                        return false, nil
                }
                return false, err
        }
        if s.adjuster != nil {
                if err := s.adjuster.AdjustCommentLikeCount(ctx, commentType, commentID, 1); err != nil {
                        s.logger.Warn("Like: adjust like_count failed",
                                zap.String("comment_type", commentType),
                                zap.String("comment_id", commentID), zap.Error(err))
                }
        }
        return true, nil
}

// Unlike removes the like. Idempotent.
func (s *Service) Unlike(ctx context.Context, commentType, userID, commentID string) (bool, error) {
        if !isValidType(commentType) {
                return false, utils.ErrBadRequest
        }
        exists, err := s.repo.Exists(ctx, userID, commentType, commentID)
        if err != nil {
                return false, err
        }
        if !exists {
                return false, nil
        }
        if err := s.repo.Delete(ctx, userID, commentType, commentID); err != nil {
                return false, err
        }
        if s.adjuster != nil {
                if err := s.adjuster.AdjustCommentLikeCount(ctx, commentType, commentID, -1); err != nil {
                        s.logger.Warn("Unlike: adjust like_count failed",
                                zap.String("comment_type", commentType),
                                zap.String("comment_id", commentID), zap.Error(err))
                }
        }
        return true, nil
}

// Toggle flips the like state: if the user has NOT liked → like; if already
// liked → unlike. Returns the NEW state (true = liked, false = unliked).
func (s *Service) Toggle(ctx context.Context, commentType, userID, commentID string) (bool, error) {
        if !isValidType(commentType) {
                return false, utils.ErrBadRequest
        }
        exists, err := s.repo.Exists(ctx, userID, commentType, commentID)
        if err != nil {
                return false, err
        }
        if exists {
                _, err := s.Unlike(ctx, commentType, userID, commentID)
                if err != nil {
                        return false, err
                }
                return false, nil
        }
        _, err = s.Like(ctx, commentType, userID, commentID)
        if err != nil {
                return false, err
        }
        return true, nil
}

// HasLiked reports whether userID has liked commentID of the given commentType.
func (s *Service) HasLiked(ctx context.Context, commentType, userID, commentID string) (bool, error) {
        if !isValidType(commentType) {
                return false, utils.ErrBadRequest
        }
        return s.repo.Exists(ctx, userID, commentType, commentID)
}

// Count returns the like count for commentID of the given commentType.
func (s *Service) Count(ctx context.Context, commentType, commentID string) (int64, error) {
        if !isValidType(commentType) {
                return 0, utils.ErrBadRequest
        }
        return s.repo.Count(ctx, commentType, commentID)
}

// DeleteAllForUser removes every comment like by userID (account deletion).
func (s *Service) DeleteAllForUser(ctx context.Context, userID string) error {
        return s.repo.DeleteAllForUser(ctx, userID)
}

// DeleteAllForComment removes every like on a specific comment (comment deletion).
func (s *Service) DeleteAllForComment(ctx context.Context, commentType, commentID string) error {
        return s.repo.DeleteAllForComment(ctx, commentType, commentID)
}

func isValidType(t string) bool {
        return t == CommentTypeBook || t == CommentTypeChapter || t == CommentTypeParagraph
}

func isAppConflict(err error) bool {
        if ae, ok := utils.IsAppError(err); ok {
                return ae.Code == http.StatusConflict
        }
        return false
}
