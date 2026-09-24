// Package preferences — contentprefs.go: adult content visibility toggle.
//
// GET   /users/me/content-preferences         — read toggle + age eligibility
// PATCH /users/me/content-preferences         — update toggle (age-gated)
//
// Effective visibility = IsAdult(birth_date) AND AdultContentEnabled.
// Under-18 users cannot enable the toggle (returns 403).
package preferences

import (
	"context"
	"net/http"
	"time"

	"github.com/writwhit/backend/main/controller/user"
	"github.com/writwhit/backend/main/modules/userprivacy"
	"github.com/writwhit/backend/main/utils"
)

// ContentPreferencesResponse is the wire body for GET /users/me/content-preferences.
type ContentPreferencesResponse struct {
	AdultContentEnabled bool `json:"adult_content_enabled"`
	IsAdult             bool `json:"is_adult"`
	CanEnable           bool `json:"can_enable"`
}

// UpdateContentPreferencesRequest is the wire body for PATCH.
type UpdateContentPreferencesRequest struct {
	AdultContentEnabled *bool `json:"adult_content_enabled" binding:"required"`
}

// PrivacyRepo is the minimal interface from userprivacy module.
type PrivacyRepo interface {
	GetOrCreate(ctx context.Context, userID string) (*userprivacy.UserPrivacy, error)
	SetAdultContentEnabled(ctx context.Context, userID string, enabled bool) error
}

// GetContentPreferences returns the user's adult content toggle + eligibility.
func (s *Service) GetContentPreferences(ctx context.Context, userID string) (*ContentPreferencesResponse, error) {
	if s == nil || s.privacy == nil {
		return nil, utils.New(http.StatusServiceUnavailable, "service not configured")
	}
	if userID == "" {
		return nil, utils.ErrBadRequest
	}
	p, err := s.privacy.GetOrCreate(ctx, userID)
	if err != nil {
		return nil, err
	}
	isAdult := s.checkUserIsAdult(ctx, userID)
	return &ContentPreferencesResponse{
		AdultContentEnabled: p.AdultContentEnabled,
		IsAdult:             isAdult,
		CanEnable:           isAdult && !p.AdultContentEnabled,
	}, nil
}

// UpdateContentPreferences sets the adult content toggle.
// Returns 403 if user is under 18 (age-gated validation).
func (s *Service) UpdateContentPreferences(ctx context.Context, userID string, req UpdateContentPreferencesRequest) (*ContentPreferencesResponse, error) {
	if s == nil || s.privacy == nil {
		return nil, utils.New(http.StatusServiceUnavailable, "service not configured")
	}
	if userID == "" {
		return nil, utils.ErrBadRequest
	}
	if req.AdultContentEnabled == nil {
		return nil, utils.ErrBadRequest
	}
	if *req.AdultContentEnabled {
		if !s.checkUserIsAdult(ctx, userID) {
			return nil, utils.New(http.StatusForbidden, "you must be 18+ to enable adult content")
		}
	}
	if err := s.privacy.SetAdultContentEnabled(ctx, userID, *req.AdultContentEnabled); err != nil {
		return nil, err
	}
	s.cache.Delete(userID)
	return s.GetContentPreferences(ctx, userID)
}

// checkUserIsAdult queries the user's birth_date and returns IsAdult(birthDate).
// Returns false on any error (defensive — deny by default).
func (s *Service) checkUserIsAdult(ctx context.Context, userID string) bool {
	var birthDate *time.Time
	err := s.db.WithContext(ctx).
		Table("users").
		Select("birth_date").
		Where("id = ?", userID).
		Scan(&birthDate).Error
	if err != nil {
		return false
	}
	return user.IsAdult(birthDate)
}
