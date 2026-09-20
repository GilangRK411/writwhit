// Package follower — service.go is the business-logic layer for the Follow
// relationship. The service depends on the user.Repository to validate
// that the followee exists and is active (follows of private / deleted
// accounts are rejected with utils.ErrNotFound). The follower package
// already imports user (the repo returns []user.User), so reusing the
// user repo here does not create a new cross-package dependency.
//
// Counts (FollowerCount / FollowingCount) are computed via COUNT(*) on
// the user_followers table rather than maintained as denormalised columns
// on the users table — simpler and always-consistent at the cost of a
// COUNT query per profile view.
package follower

import (
        "context"
        "errors"
        "net/http"

        "go.uber.org/zap"

        "github.com/writwhit/backend/main/controller/user"
        "github.com/writwhit/backend/main/dto"
        "github.com/writwhit/backend/main/event"
        "github.com/writwhit/backend/main/logger"
        "github.com/writwhit/backend/main/utils"
)

// ListPrivacyChecker reports whether the owner's follower / following
// lists are private (hidden from non-owner viewers). Implemented by the
// wiring layer via an adapter wrapping userprivacy.Repository.
type ListPrivacyChecker interface {
        IsFollowersListPrivate(ctx context.Context, ownerID string) (bool, error)
        IsFollowingListPrivate(ctx context.Context, ownerID string) (bool, error)
}

// Service is the follower-domain business-logic layer.
type Service struct {
        repo            Repository
        userRepo        user.Repository
        privacyChecker  ListPrivacyChecker
        publisher       *event.Publisher
        logger          *zap.Logger
}

// NewService wires the service. userRepo is REQUIRED — without it the
// service cannot validate the followee's existence / status and Follow
// will reject with utils.ErrNotFound (fail-safe).
func NewService(repo Repository, userRepo user.Repository, log *zap.Logger) *Service {
        if log == nil {
                log = logger.L
        }
        return &Service{repo: repo, userRepo: userRepo, logger: log}
}

// SetListPrivacyChecker wires the privacy checker used to gate the
// follower / following list endpoints. When nil, list privacy is not
// enforced (all lists are visible) — callers that want enforcement must wire this.
func (s *Service) SetListPrivacyChecker(c ListPrivacyChecker) *Service {
        s.privacyChecker = c
        return s
}

// SetEventPublisher wires the event publisher used to dispatch
// user.followed / user.unfollowed events. When nil, the service does not
// dispatch events.
func (s *Service) SetEventPublisher(p *event.Publisher) *Service {
        s.publisher = p
        return s
}

// Follow creates a (followerID → followeeID) relationship. Self-follow is
// rejected with utils.ErrBadRequest. Following a private, suspended or
// soft-deleted account is rejected with utils.ErrNotFound (the followee
// effectively doesn't exist for the requester). Idempotent: an existing
// follow is not an error.
func (s *Service) Follow(ctx context.Context, followerID, followeeID string) error {
        if followerID == "" || followeeID == "" {
                return utils.ErrBadRequest
        }
        if followerID == followeeID {
                return utils.New(http.StatusBadRequest, "cannot follow yourself")
        }
        if s.userRepo == nil {
                return utils.ErrNotFound
        }
        resolved, err := s.resolveUserID(ctx, followeeID)
        if err != nil {
                if errors.Is(err, utils.ErrNotFound) {
                        return utils.ErrNotFound
                }
                return utils.Wrap(err, http.StatusInternalServerError, "lookup followee")
        }
        if resolved.Status != "active" {
                return utils.ErrNotFound
        }
        if followerID == resolved.ID {
                return utils.New(http.StatusBadRequest, "cannot follow yourself")
        }
        if err := s.repo.Follow(ctx, followerID, resolved.ID); err != nil {
                if errors.Is(err, utils.ErrConflict) {
                        return nil
                }
                return err
        }
        if s.publisher != nil {
                s.publisher.PublishUserFollowed(ctx, followerID, resolved.ID)
        }
        return nil
}

// Unfollow removes the relationship. Idempotent — a missing row is not
// an error. followeeID may be a username OR a user ID.
func (s *Service) Unfollow(ctx context.Context, followerID, followeeID string) error {
        if followerID == "" || followeeID == "" {
                return utils.ErrBadRequest
        }
        resolved, err := s.resolveUserID(ctx, followeeID)
        if err != nil {
                if errors.Is(err, utils.ErrNotFound) {
                        return nil
                }
                return utils.Wrap(err, http.StatusInternalServerError, "lookup followee")
        }
        if err := s.repo.Unfollow(ctx, followerID, resolved.ID); err != nil {
                return err
        }
        if s.publisher != nil {
                s.publisher.PublishUserUnfollowed(ctx, followerID, resolved.ID)
        }
        return nil
}

// Toggle flips the follow state: if the user is NOT following → follow;
// if already following → unfollow. Returns the NEW state (true = following,
// false = not following).
func (s *Service) Toggle(ctx context.Context, followerID, followeeID string) (bool, error) {
        if followerID == "" || followeeID == "" {
                return false, utils.ErrBadRequest
        }
        if followerID == followeeID {
                return false, utils.New(http.StatusBadRequest, "cannot follow yourself")
        }
        resolved, err := s.resolveUserID(ctx, followeeID)
        if err != nil {
                if errors.Is(err, utils.ErrNotFound) {
                        return false, utils.ErrNotFound
                }
                return false, utils.Wrap(err, http.StatusInternalServerError, "lookup followee")
        }
        if followerID == resolved.ID {
                return false, utils.New(http.StatusBadRequest, "cannot follow yourself")
        }
        if resolved.Status != "active" {
                return false, utils.ErrNotFound
        }
        isFollowing, err := s.repo.IsFollowing(ctx, followerID, resolved.ID)
        if err != nil {
                return false, err
        }
        if isFollowing {
                if err := s.repo.Unfollow(ctx, followerID, resolved.ID); err != nil {
                        return false, err
                }
                if s.publisher != nil {
                        s.publisher.PublishUserUnfollowed(ctx, followerID, resolved.ID)
                }
                return false, nil
        }
        if err := s.repo.Follow(ctx, followerID, resolved.ID); err != nil {
                if errors.Is(err, utils.ErrConflict) {
                        return true, nil
                }
                return false, err
        }
        if s.publisher != nil {
                s.publisher.PublishUserFollowed(ctx, followerID, resolved.ID)
        }
        return true, nil
}

// IsFollowing reports whether followerID follows followeeID. followeeID may
// be a username OR a user ID.
func (s *Service) IsFollowing(ctx context.Context, followerID, followeeID string) (bool, error) {
        if followerID == "" || followeeID == "" {
                return false, utils.ErrBadRequest
        }
        resolved, err := s.resolveUserID(ctx, followeeID)
        if err != nil {
                if errors.Is(err, utils.ErrNotFound) {
                        return false, nil
                }
                return false, utils.Wrap(err, http.StatusInternalServerError, "lookup followee")
        }
        return s.repo.IsFollowing(ctx, followerID, resolved.ID)
}

// ListFollowers returns the users following userID. userID may be a username
// OR a user ID. requesterID is the authenticated user (may differ from userID). 
func (s *Service) ListFollowers(ctx context.Context, requesterID, userID string, page, pageSize int) ([]dto.UserResponse, int64, error) {
        resolvedID, err := s.resolveUserIDOnly(ctx, userID)
        if err != nil {
                if errors.Is(err, utils.ErrNotFound) {
                        return []dto.UserResponse{}, 0, nil
                }
                return nil, 0, err
        }
        if s.privacyChecker != nil && requesterID != resolvedID {
                if isPrivate, perr := s.privacyChecker.IsFollowersListPrivate(ctx, resolvedID); perr == nil && isPrivate {
                        return []dto.UserResponse{}, 0, nil
                } else if perr != nil {
                        s.logger.Warn("ListFollowers: privacy check failed", zap.Error(perr))
                }
        }
        users, total, err := s.repo.ListFollowers(ctx, resolvedID, page, pageSize)
        if err != nil {
                return nil, 0, err
        }
        out := make([]dto.UserResponse, 0, len(users))
        for i := range users {
                out = append(out, users[i].ToDTO())
        }
        return out, total, nil
}

// ListFollowing returns the users that userID follows. userID may be a
// username OR a user ID.
func (s *Service) ListFollowing(ctx context.Context, requesterID, userID string, page, pageSize int) ([]dto.UserResponse, int64, error) {
        resolvedID, err := s.resolveUserIDOnly(ctx, userID)
        if err != nil {
                if errors.Is(err, utils.ErrNotFound) {
                        return []dto.UserResponse{}, 0, nil
                }
                return nil, 0, err
        }
        if s.privacyChecker != nil && requesterID != resolvedID {
                if isPrivate, perr := s.privacyChecker.IsFollowingListPrivate(ctx, resolvedID); perr == nil && isPrivate {
                        return []dto.UserResponse{}, 0, nil
                } else if perr != nil {
                        s.logger.Warn("ListFollowing: privacy check failed", zap.Error(perr))
                }
        }
        users, total, err := s.repo.ListFollowing(ctx, resolvedID, page, pageSize)
        if err != nil {
                return nil, 0, err
        }
        out := make([]dto.UserResponse, 0, len(users))
        for i := range users {
                out = append(out, users[i].ToDTO())
        }
        return out, total, nil
}

// resolveUserID resolves an identifier (username or user ID) to a *user.User.
// Tries FindByUsername first; falls back to FindByID for forward-compat with
// clients that pass a literal user ID.
func (s *Service) resolveUserID(ctx context.Context, identifier string) (*user.User, error) {
        if s.userRepo == nil {
                return nil, utils.ErrNotFound
        }
        if u, err := s.userRepo.FindByUsername(ctx, identifier); err == nil {
                return u, nil
        }
        return s.userRepo.FindByID(ctx, identifier)
}

// resolveUserIDOnly is a thin wrapper that returns just the user ID.
func (s *Service) resolveUserIDOnly(ctx context.Context, identifier string) (string, error) {
        u, err := s.resolveUserID(ctx, identifier)
        if err != nil {
                return "", err
        }
        return u.ID, nil
}

// CountFollowers returns the follower count for userID.
func (s *Service) CountFollowers(ctx context.Context, userID string) (int64, error) {
        return s.repo.CountFollowers(ctx, userID)
}

// CountFollowing returns the following count for userID.
func (s *Service) CountFollowing(ctx context.Context, userID string) (int64, error) {
        return s.repo.CountFollowing(ctx, userID)
}

// UnfollowAll is invoked by the wiring layer during account deletion to
// clean up every follow relationship (in either direction) for userID.
// Exposed at the service layer so the wiring layer can call it as part of
// a multi-domain cleanup transaction without coupling user → follower.
func (s *Service) UnfollowAll(ctx context.Context, userID string) error {
        return s.repo.UnfollowAll(ctx, userID)
}