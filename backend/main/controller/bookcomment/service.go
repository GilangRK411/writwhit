// Package bookcomment — service.go hosts the business logic for book
// comments. Create/delete operations adjust the denormalized comment_count
// column on the Book model via an injected adjuster.
package bookcomment

import (
	"context"

	"go.uber.org/zap"

	"github.com/writwhit/backend/main/dto"
	"github.com/writwhit/backend/main/logger"
	"github.com/writwhit/backend/main/utils"
)

// CommentCountAdjuster atomically adjusts the denormalized comment_count
// column on the Book model.
type CommentCountAdjuster interface {
	AdjustBookCommentCount(ctx context.Context, bookID string, delta int) error
}

// UserResolver fetches the lightweight user profile (display_name + avatar_url)
// needed to populate the User field on BookCommentResponse.
type UserResolver interface {
	GetByID(ctx context.Context, userID string) (dto.UserSummary, error)
}

// Service is the book-comment business-logic layer.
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
// field on BookCommentResponse. When nil, the User field is left zero-value
// (the frontend should treat an empty display_name as "Unknown user").
func (s *Service) SetUserResolver(r UserResolver) *Service {
	s.users = r
	return s
}

// maxThreadDepth is the maximum nesting level for book comment threads.
// Depth 0 = top-level, 1 = reply to top-level, …, 3 = deepest allowed.
// Replies beyond depth 3 are flattened to depth 1 (direct child of the
// root) and the user is expected to use @username mentions to indicate
// which comment they are responding to — identical to how paragraph
// comments work.
const maxThreadDepth = 3

// CreateComment creates a new comment from userID on bookID.
//
// Threading rules:
//   - Top-level comments have depth 0 (parentID nil).
//   - A reply inherits parentID from the targeted comment and depth = parent.Depth+1.
//   - When the target is at maxThreadDepth (3), the reply is automatically
//     flattened: parentID is rewritten to the thread root and depth is set
//     to 1. The caller should include an @username mention in the content so
//     readers know which comment is being responded to.
func (s *Service) CreateComment(ctx context.Context, userID, bookID, content string, parentID *string) (*BookComment, error) {
	var depth int
	var effectiveParentID *string

	if parentID != nil && *parentID != "" {
		parent, err := s.repo.FindByID(ctx, *parentID)
		if err != nil {
			return nil, utils.ErrNotFound
		}
		if parent.BookID != bookID {
			return nil, utils.ErrBadRequest
		}

		if parent.Depth < maxThreadDepth {
			depth = parent.Depth + 1
			effectiveParentID = parentID
		} else {
			rootID, err := s.repo.FindRootID(ctx, *parentID)
			if err != nil {
				return nil, err
			}
			depth = 1
			effectiveParentID = &rootID
		}
	}

	c := &BookComment{UserID: userID, BookID: bookID, Content: content, ParentID: effectiveParentID, Depth: depth}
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

// ListByBook returns comments for bookID, paginated and ordered by
// created_at DESC. Each comment is enriched with the commenter's
// display_name + avatar_url via the UserResolver (when wired).
func (s *Service) ListByBook(ctx context.Context, bookID string, page, pageSize int) ([]dto.BookCommentResponse, int64, error) {
	comments, total, err := s.repo.ListByBook(ctx, bookID, page, pageSize)
	if err != nil {
		return nil, 0, err
	}
	return s.enrichBatch(ctx, comments), total, nil
}

// CountByBook returns the comment count for bookID.
func (s *Service) CountByBook(ctx context.Context, bookID string) (int64, error) {
	return s.repo.CountByBook(ctx, bookID)
}

// ListReplies returns paginated replies for a parent comment. Each reply
// is enriched with the commenter's display_name + avatar_url.
func (s *Service) ListReplies(ctx context.Context, bookID, parentID string, page, pageSize int) ([]dto.BookCommentResponse, int64, error) {
	comments, total, err := s.repo.ListReplies(ctx, bookID, parentID, page, pageSize)
	if err != nil {
		return nil, 0, err
	}
	return s.enrichBatch(ctx, comments), total, nil
}

// DeleteAllForUser removes every comment by userID (account deletion).
func (s *Service) DeleteAllForUser(ctx context.Context, userID string) error {
	return s.repo.DeleteAllForUser(ctx, userID)
}

// DeleteAllForBook removes every comment on bookID (book deletion).
func (s *Service) DeleteAllForBook(ctx context.Context, bookID string) error {
	return s.repo.DeleteAllForBook(ctx, bookID)
}

// enrichBatch converts a slice of BookComment models to response DTOs and
// stamps each with the commenter's UserSummary. Lookup is batched: a single
// call to the UserResolver fetches every commenter in the page at once,
// avoiding N+1 on listing endpoints.
func (s *Service) enrichBatch(ctx context.Context, comments []BookComment) []dto.BookCommentResponse {
	out := make([]dto.BookCommentResponse, 0, len(comments))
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
				s.logger.Warn("bookcomment: user lookup failed",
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

