// Package userprivacy — repo.go implements the repository pattern over GORM.
// The Repository interface decouples the user + follower services from gorm;
// gormRepository is the production implementation.
//
// GetOrCreate is the primary entry point: it loads the row for userID, or
// creates one with defaults (BirthDatePrivate=true, others=false) when it
// does not yet exist. This makes the privacy feature work for existing
// users without a mass backfill — the row materialises on first access.
package userprivacy

import (
	"context"
	"errors"

	"github.com/writwhit/backend/main/database"
	"github.com/writwhit/backend/main/utils"
	"gorm.io/gorm"
)

// Repository is the persistence contract for the UserPrivacy aggregate.
type Repository interface {
	// GetOrCreate loads the privacy row for userID, creating one with
	// defaults when it does not exist.
	GetOrCreate(ctx context.Context, userID string) (*UserPrivacy, error)
	// GetByUserID loads the privacy row. Returns utils.ErrNotFound when absent.
	GetByUserID(ctx context.Context, userID string) (*UserPrivacy, error)
	// Update persists changes to an already-loaded UserPrivacy row.
	Update(ctx context.Context, p *UserPrivacy) error
	// SetAdultContentEnabled atomically sets the adult_content_enabled column.
	// Creates the privacy row with defaults if it doesn't exist yet.
	SetAdultContentEnabled(ctx context.Context, userID string, enabled bool) error
}

// gormRepository implements Repository over *gorm.DB.
type gormRepository struct {
	db *gorm.DB
}

// NewRepository builds a Repository. db may be nil — it falls back to the
// package-level singleton database.GetDB().
func NewRepository(db *gorm.DB) Repository {
	if db == nil {
		db = database.GetDB()
	}
	return &gormRepository{db: db}
}

// GetOrCreate loads the privacy row for userID, creating one with defaults
// when it does not exist. The newly-created row uses the model's GORM tag
// defaults (birth_date_private=true, others=false) — BeforeCreate does NOT
// override them, so the DB-side defaults apply on first INSERT.
func (r *gormRepository) GetOrCreate(ctx context.Context, userID string) (*UserPrivacy, error) {
	if userID == "" {
		return nil, utils.ErrBadRequest
	}
	if p, err := r.GetByUserID(ctx, userID); err == nil {
		return p, nil
	} else if !errors.Is(err, utils.ErrNotFound) {
		return nil, err
	}
	p := &UserPrivacy{UserID: userID}
	if err := r.db.WithContext(ctx).Create(p).Error; err != nil {
		if p2, ferr := r.GetByUserID(ctx, userID); ferr == nil {
			return p2, nil
		}
		return nil, err
	}
	return p, nil
}

// GetByUserID loads the privacy row for userID.
func (r *gormRepository) GetByUserID(ctx context.Context, userID string) (*UserPrivacy, error) {
	var p UserPrivacy
	if err := r.db.WithContext(ctx).First(&p, "user_id = ?", userID).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, utils.ErrNotFound
		}
		return nil, err
	}
	return &p, nil
}

// Update persists changes to an already-loaded UserPrivacy row. Full-record
// save — callers should load via GetOrCreate first, then mutate the *_private
// fields they want to change, then call Update.
func (r *gormRepository) Update(ctx context.Context, p *UserPrivacy) error {
	return r.db.WithContext(ctx).Save(p).Error
}

// SetAdultContentEnabled atomically sets the adult_content_enabled column.
// Creates the privacy row with defaults if it doesn't exist, then updates.
func (r *gormRepository) SetAdultContentEnabled(ctx context.Context, userID string, enabled bool) error {
	p, err := r.GetOrCreate(ctx, userID)
	if err != nil {
		return err
	}
	p.AdultContentEnabled = enabled
	return r.db.WithContext(ctx).Model(&UserPrivacy{}).
		Where("user_id = ?", userID).
		UpdateColumn("adult_content_enabled", enabled).Error
}
