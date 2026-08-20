// Package bookfollower — service.go is the business-logic layer for the
// BookFollow relationship. Unlike the user-to-user follower package, this
// service deliberately does NOT validate the target's existence via a
// book.Repository lookup: the wiring layer is expected to register only
// reachable books (e.g. public / non-deleted). The handler validates the
// auth user via middleware.UserID; book existence / privacy gating is the
// responsibility of the wiring layer if needed.
//
// The service is idempotent on both Follow (ErrConflict → success) and
// Unfollow (missing row → success), matching the follower package's
// semantics so clients can retry safely after network blips.
//
// Counts (CountFollowers) are computed via COUNT(*) on the book_follower
// table rather than maintained as a denormalised column on books. The
// book model has a FollowerCount column for read-path performance; an
// adjuster hook (mirroring the like.LikeCountAdjuster pattern) can be
// added later when the wiring layer wants to keep it in sync without a
// cross-package import here.
package bookfollower

import (
	"context"
	"errors"
	"net/http"

	"go.uber.org/zap"

	"github.com/writwhit/backend/main/dto"
	"github.com/writwhit/backend/main/logger"
	"github.com/writwhit/backend/main/utils"
)

// Service is the bookfollower-domain business-logic layer.
type Service struct {
	repo   Repository
	logger *zap.Logger
}

// NewService wires the service. log may be nil — it falls back to the
// package-level logger.L singleton.
func NewService(repo Repository, log *zap.Logger) *Service {
	if log == nil {
		log = logger.L
	}
	return &Service{repo: repo, logger: log}
}

// Follow creates a (userID → bookID) relationship. Self-follow is
// nonsensical for books (a user can't be a book), but the empty-string
// guards below reject malformed input. Idempotent: an existing follow is
// not an error — ErrConflict is translated to nil so callers can issue
// POST /books/:id/follow on every page load and rely on the API to be
// idempotent.
func (s *Service) Follow(ctx context.Context, userID, bookID string) error {
	if userID == "" || bookID == "" {
		return utils.ErrBadRequest
	}
	if userID == bookID {
		// Defensive: never insert a row whose user_id == book_id. This
		// should never happen in practice (they reference different
		// tables) but the guard is cheap and surfaces bugs early.
		return utils.New(http.StatusBadRequest, "cannot follow yourself")
	}
	if err := s.repo.Follow(ctx, userID, bookID); err != nil {
		// ErrConflict (already following) is treated as success — the
		// desired state is achieved.
		if errors.Is(err, utils.ErrConflict) {
			return nil
		}
		return err
	}
	return nil
}

// Unfollow removes the relationship. Idempotent — a missing row is not
// an error (the desired state "not following" is achieved).
func (s *Service) Unfollow(ctx context.Context, userID, bookID string) error {
	if userID == "" || bookID == "" {
		return utils.ErrBadRequest
	}
	return s.repo.Unfollow(ctx, userID, bookID)
}

// IsFollowing reports whether userID follows bookID.
func (s *Service) IsFollowing(ctx context.Context, userID, bookID string) (bool, error) {
	if userID == "" || bookID == "" {
		return false, utils.ErrBadRequest
	}
	return s.repo.IsFollowing(ctx, userID, bookID)
}

// CountFollowers returns the follower count for bookID.
func (s *Service) CountFollowers(ctx context.Context, bookID string) (int64, error) {
	if bookID == "" {
		return 0, utils.ErrBadRequest
	}
	return s.repo.CountFollowers(ctx, bookID)
}

// ListFollowers returns the users following bookID, paginated, as
// dto.UserResponse. requesterID is the authenticated user (may be
// empty for anonymous reads); reserved for future privacy gating —
// e.g. restricting the follower list of a private book to the author.
// Currently every book's follower list is public.
func (s *Service) ListFollowers(ctx context.Context, requesterID, bookID string, page, pageSize int) ([]dto.UserResponse, int64, error) {
	if bookID == "" {
		return nil, 0, utils.ErrBadRequest
	}
	users, total, err := s.repo.ListFollowers(ctx, bookID, page, pageSize)
	if err != nil {
		return nil, 0, err
	}
	out := make([]dto.UserResponse, 0, len(users))
	for i := range users {
		out = append(out, users[i].ToDTO())
	}
	return out, total, nil
}

// UnfollowAllForUser is invoked by the wiring layer during account
// deletion to clean up every book-follow row for userID. Exposed at the
// service layer so the wiring layer can call it as part of a multi-
// domain cleanup transaction without coupling user → bookfollower.
func (s *Service) UnfollowAllForUser(ctx context.Context, userID string) error {
	if userID == "" {
		return utils.ErrBadRequest
	}
	return s.repo.UnfollowAllForUser(ctx, userID)
}

// UnfollowAllForBook is invoked by the wiring layer during book deletion
// to clean up every book-follow row for bookID. Exposed at the service
// layer so the wiring layer can call it as part of a multi-domain
// cleanup transaction without coupling book → bookfollower.
func (s *Service) UnfollowAllForBook(ctx context.Context, bookID string) error {
	if bookID == "" {
		return utils.ErrBadRequest
	}
	return s.repo.UnfollowAllForBook(ctx, bookID)
}
