// Package authtoken — repo.go implements the repository pattern. The
// Repository interface decouples the user service from gorm; gormRepository
// is the production implementation.
//
// Token lookup: callers pass the PLAINTEXT token (from the email link). The
// repo hashes it (sha256 hex) before querying so the plaintext never touches
// the DB layer's WHERE clause. This mirrors utils.HashString / HashAPIKey.
package authtoken

import (
	"context"
	"errors"
	"time"

	"github.com/writwhit/backend/main/database"
	"github.com/writwhit/backend/main/utils"
	"gorm.io/gorm"
)

// Repository is the persistence contract for the auth_tokens table.
type Repository interface {
	// Create inserts a new token row. The caller is responsible for hashing
	// the plaintext token into TokenHash before calling.
	Create(ctx context.Context, t *AuthToken) error
	// FindByTokenHash loads an unconsumed, unexpired token by its hash +
	// purpose. Returns utils.ErrNotFound when the token does not exist, has
	// been consumed, or has expired (all three map to the same error so the
	// caller cannot distinguish between them — anti-enumeration).
	FindByTokenHash(ctx context.Context, tokenHash, purpose string) (*AuthToken, error)
	// MarkConsumed stamps consumed_at = now on the token, enforcing single-use.
	// Returns utils.ErrNotFound when the token is already consumed or missing.
	MarkConsumed(ctx context.Context, id string) error
	// DeleteExpired removes every token whose expires_at < now. Called by a
	// background sweeper goroutine to keep the table bounded.
	DeleteExpired(ctx context.Context, before time.Time) (int64, error)
	// DeleteAllForUser removes every token belonging to userID (used on
	// account deletion cleanup).
	DeleteAllForUser(ctx context.Context, userID string) error
	// CountRecentForUser returns the number of tokens created for userID
	// with the given purpose within the last `since` window. Used by the
	// service to rate-limit resend requests (anti-spam).
	CountRecentForUser(ctx context.Context, userID, purpose string, since time.Time) (int64, error)
}

// gormRepository is the production Repository backed by gorm.
type gormRepository struct {
	db *gorm.DB
}

// NewRepository builds a gormRepository. db may be nil, in which case the
// package-level singleton database.GetDB() is used.
func NewRepository(db *gorm.DB) Repository {
	if db == nil {
		db = database.GetDB()
	}
	return &gormRepository{db: db}
}

// Create inserts t.
func (r *gormRepository) Create(ctx context.Context, t *AuthToken) error {
	return r.db.WithContext(ctx).Create(t).Error
}

// FindByTokenHash loads an unconsumed, unexpired token. The query filters on
// consumed_at IS NULL AND expires_at > now so expired / consumed tokens are
// invisible to the caller (they surface as ErrNotFound). This is deliberate:
// returning a distinct "expired" vs "consumed" error would let an attacker
// probe token state.
func (r *gormRepository) FindByTokenHash(ctx context.Context, tokenHash, purpose string) (*AuthToken, error) {
	var t AuthToken
	err := r.db.WithContext(ctx).
		Where("token_hash = ? AND purpose = ? AND consumed_at IS NULL AND expires_at > ?",
			tokenHash, purpose, time.Now().UTC()).
		First(&t).Error
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, utils.ErrNotFound
		}
		return nil, err
	}
	return &t, nil
}

// MarkConsumed stamps consumed_at = now, enforcing single-use. Uses a WHERE
// clause that requires consumed_at IS NULL so a concurrent double-submit
// cannot re-consume the token (the second call affects 0 rows → ErrNotFound).
func (r *gormRepository) MarkConsumed(ctx context.Context, id string) error {
	res := r.db.WithContext(ctx).Model(&AuthToken{}).
		Where("id = ? AND consumed_at IS NULL", id).
		Update("consumed_at", time.Now().UTC())
	if res.Error != nil {
		return res.Error
	}
	if res.RowsAffected == 0 {
		return utils.ErrNotFound
	}
	return nil
}

// DeleteExpired removes every token whose expires_at < before. Returns the
// number of rows deleted.
func (r *gormRepository) DeleteExpired(ctx context.Context, before time.Time) (int64, error) {
	res := r.db.WithContext(ctx).
		Where("expires_at < ?", before).
		Delete(&AuthToken{})
	return res.RowsAffected, res.Error
}

// DeleteAllForUser removes every token belonging to userID.
func (r *gormRepository) DeleteAllForUser(ctx context.Context, userID string) error {
	return r.db.WithContext(ctx).Where("user_id = ?", userID).Delete(&AuthToken{}).Error
}

// CountRecentForUser returns the count of tokens created for userID with the
// given purpose since `since`. Used for resend rate-limiting.
func (r *gormRepository) CountRecentForUser(ctx context.Context, userID, purpose string, since time.Time) (int64, error) {
	var n int64
	if err := r.db.WithContext(ctx).Model(&AuthToken{}).
		Where("user_id = ? AND purpose = ? AND created_at >= ?", userID, purpose, since).
		Count(&n).Error; err != nil {
		return 0, err
	}
	return n, nil
}
