// Package paragraphcomment — service.go hosts the business logic for paragraph
// comments. Create/delete operations adjust the denormalized comment_count
// column on the Paragraph model via an injected adjuster.
package paragraphcomment

import (
	"context"

	"net/http"

	"go.uber.org/zap"

	"github.com/writwhit/backend/main/dto"
	"github.com/writwhit/backend/main/logger"
	"github.com/writwhit/backend/main/utils"
)

// CommentCountAdjuster atomically adjusts the denormalized comment_count
// column on the Paragraph model.
type CommentCountAdjuster interface {
	AdjustParagraphCommentCount(ctx context.Context, paragraphID string, delta int) error
}

// UserResolver fetches the lightweight user profile (display_name + avatar_url)
// needed to populate the User field on ParagraphCommentResponse.
type UserResolver interface {
	GetByID(ctx context.Context, userID string) (dto.UserSummary, error)
}

// Service is the paragraph-comment business-logic layer.
type Service struct {
	repo      Repository
	adjuster  CommentCountAdjuster
	users     UserResolver      
	logger    *zap.Logger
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

// SetUserResolver wires the user-profile resolver used to populate the User
// field on ParagraphCommentResponse.
func (s *Service) SetUserResolver(r UserResolver) *Service {
	s.users = r
	return s
}

// CreateComment creates a new comment from userID on paragraphID.
func (s *Service) CreateComment(ctx context.Context, userID, paragraphID, content string, parentID *string) (*ParagraphComment, error) {
	// Validate parent comment when replying.
	if parentID != nil && *parentID != "" {
		parent, err := s.repo.FindByID(ctx, *parentID)
		if err != nil {
			return nil, utils.ErrNotFound
		}
		if parent.ParagraphID != paragraphID {
			return nil, utils.ErrBadRequest
		}
		// YouTube-style: only 1 level of replies allowed.
		if parent.ParentID != nil {
			return nil, utils.New(http.StatusBadRequest, "cannot reply to a reply; use @username to mention the user in a reply to the top-level comment")
		}
	}
	c := &ParagraphComment{UserID: userID, ParagraphID: paragraphID, Content: content, ParentID: parentID}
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

// ListByParagraph returns comments for paragraphID, paginated and ordered
// by created_at DESC. Each comment is enriched with the commenter's
// display_name + avatar_url via the UserResolver (when wired).
func (s *Service) ListByParagraph(ctx context.Context, paragraphID string, page, pageSize int) ([]dto.ParagraphCommentResponse, int64, error) {
	comments, total, err := s.repo.ListByParagraph(ctx, paragraphID, page, pageSize)
	if err != nil {
		return nil, 0, err
	}
	return s.enrichBatch(ctx, comments), total, nil
}

// CountByParagraph returns the comment count for paragraphID.
func (s *Service) CountByParagraph(ctx context.Context, paragraphID string) (int64, error) {
	return s.repo.CountByParagraph(ctx, paragraphID)
}

// ListReplies returns paginated replies for a parent comment. Each reply
// is enriched with the commenter's display_name + avatar_url.
func (s *Service) ListReplies(ctx context.Context, paragraphID, parentID string, page, pageSize int) ([]dto.ParagraphCommentResponse, int64, error) {
	comments, total, err := s.repo.ListReplies(ctx, paragraphID, parentID, page, pageSize)
	if err != nil {
		return nil, 0, err
	}
	return s.enrichBatch(ctx, comments), total, nil
}

// DeleteAllForUser removes every comment by userID (account deletion).
func (s *Service) DeleteAllForUser(ctx context.Context, userID string) error {
	return s.repo.DeleteAllForUser(ctx, userID)
}

// DeleteAllForParagraph removes every comment on paragraphID (paragraph deletion).
func (s *Service) DeleteAllForParagraph(ctx context.Context, paragraphID string) error {
	return s.repo.DeleteAllForParagraph(ctx, paragraphID)
}

// enrichBatch converts a slice of ParagraphComment models to response DTOs
// and stamps each with the commenter's UserSummary. Lookup is batched per
// unique user_id in the page to avoid N+1.
func (s *Service) enrichBatch(ctx context.Context, comments []ParagraphComment) []dto.ParagraphCommentResponse {
	out := make([]dto.ParagraphCommentResponse, 0, len(comments))
	if len(comments) == 0 {
		return out
	}

	userIDs := make(map[string]struct{}, len(comments))
	for i := range comments {
		userIDs[comments[i].UserID] = struct{}{}
	}

	summaries := make(map[string]dto.UserSummary, len(userIDs))
	if s.users != nil {
		for uid := range userIDs {
			if sm, err := s.users.GetByID(ctx, uid); err == nil {
				summaries[uid] = sm
			} else if err != nil && err != utils.ErrNotFound {
				s.logger.Warn("paragraphcomment: user lookup failed",
					zap.String("user_id", uid), zap.Error(err))
			}
		}
	}

	for i := range comments {
		resp := comments[i].ToDTO()
		if sm, ok := summaries[comments[i].UserID]; ok {
			resp.User = sm
		}
		out = append(out, resp)
	}
	return out
}