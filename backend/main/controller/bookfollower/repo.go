// Package bookfollower — repo.go implements the repository pattern for the
// BookFollow join table. ListFollowers joins book_follower against the
// users table and returns []user.User, so this package imports
// controller/user. The dependency is one-way (user does not import
// bookfollower) so there is no cycle.
//
// The contract mirrors the follower package's Repository: Follow
// translates duplicate-key errors to utils.ErrConflict, Unfollow is
// idempotent, and the cleanup helpers (UnfollowAllForUser /
// UnfollowAllForBook) support cascading deletes from the user and book
// services respectively.
package bookfollower

import (
	"context"
	"errors"
	"strings"

	"github.com/writwhit/backend/main/controller/user"
	"github.com/writwhit/backend/main/database"
	"github.com/writwhit/backend/main/utils"
	"gorm.io/gorm"
)

// Repository is the persistence contract for the BookFollow aggregate.
// All methods accept a context so callers can propagate cancellation /
// timeouts. Errors are returned as *utils.AppError where the failure
// mode maps cleanly to an HTTP code (Conflict for duplicate follows).
type Repository interface {
	// Follow inserts a (userID, bookID) row. Returns utils.ErrConflict
	// when the relationship already exists.
	Follow(ctx context.Context, userID, bookID string) error
	// Unfollow deletes the (userID, bookID) row. Idempotent — a missing
	// row is not an error (the desired state is "not following").
	Unfollow(ctx context.Context, userID, bookID string) error
	// IsFollowing reports whether userID follows bookID.
	IsFollowing(ctx context.Context, userID, bookID string) (bool, error)
	// CountFollowers returns the number of users following bookID.
	CountFollowers(ctx context.Context, bookID string) (int64, error)
	// ListFollowers returns the users following bookID, paginated.
	// Joins book_follower against the users table.
	ListFollowers(ctx context.Context, bookID string, page, pageSize int) ([]user.User, int64, error)
	// UnfollowAllForUser removes every book-follow row for userID.
	// Called by the user service on account deletion.
	UnfollowAllForUser(ctx context.Context, userID string) error
	// UnfollowAllForBook removes every book-follow row for bookID.
	// Called by the book service on book deletion.
	UnfollowAllForBook(ctx context.Context, bookID string) error
}

// gormRepository is the production Repository backed by gorm.
type gormRepository struct {
	db *gorm.DB
}

// NewRepository builds a gormRepository. db may be nil, in which case the
// package-level singleton database.GetDB() is used; this lets the wiring
// agent skip threading the DB through every constructor when the
// singleton has been initialised via database.Connect.
func NewRepository(db *gorm.DB) Repository {
	if db == nil {
		db = database.GetDB()
	}
	return &gormRepository{db: db}
}

// Follow inserts a BookFollow row. The unique index on (UserID, BookID)
// prevents duplicates; the resulting error is translated to
// utils.ErrConflict so the service can treat "already following" as an
// idempotent success.
func (r *gormRepository) Follow(ctx context.Context, userID, bookID string) error {
	f := &BookFollow{UserID: userID, BookID: bookID}
	if err := r.db.WithContext(ctx).Create(f).Error; err != nil {
		if isDuplicateKeyErr(err) {
			return utils.ErrConflict
		}
		return err
	}
	return nil
}

// Unfollow deletes the matching row. Idempotent — a missing row is not
// an error (the desired state "not following" is achieved).
func (r *gormRepository) Unfollow(ctx context.Context, userID, bookID string) error {
	return r.db.WithContext(ctx).
		Where("user_id = ? AND book_id = ?", userID, bookID).
		Delete(&BookFollow{}).Error
}

// IsFollowing reports whether the (userID, bookID) row exists.
func (r *gormRepository) IsFollowing(ctx context.Context, userID, bookID string) (bool, error) {
	var n int64
	if err := r.db.WithContext(ctx).Model(&BookFollow{}).
		Where("user_id = ? AND book_id = ?", userID, bookID).
		Count(&n).Error; err != nil {
		return false, err
	}
	return n > 0, nil
}

// CountFollowers returns the count of users following bookID.
func (r *gormRepository) CountFollowers(ctx context.Context, bookID string) (int64, error) {
	var n int64
	if err := r.db.WithContext(ctx).Model(&BookFollow{}).
		Where("book_id = ?", bookID).Count(&n).Error; err != nil {
		return 0, err
	}
	return n, nil
}

// ListFollowers returns users following bookID, paginated. Joins the
// book_follower table (book_id = bookID) against the users table. The
// deleted_at IS NULL clause is added manually because Table("users")
// doesn't trigger gorm's automatic soft-delete filtering (Model(&User{})
// would, but we want to keep the join-driven query plan). This mirrors
// the same pattern used by follower/repo.go's ListFollowers.
func (r *gormRepository) ListFollowers(ctx context.Context, bookID string, page, pageSize int) ([]user.User, int64, error) {
	page, pageSize = clampPaging(page, pageSize)
	var total int64
	if err := r.db.WithContext(ctx).Model(&BookFollow{}).Where("book_id = ?", bookID).Count(&total).Error; err != nil {
		return nil, 0, err
	}
	var users []user.User
	offset := (page - 1) * pageSize
	err := r.db.WithContext(ctx).
		Table("users").
		Joins("JOIN book_follower ON book_follower.user_id = users.id").
		Where("book_follower.book_id = ? AND users.deleted_at IS NULL", bookID).
		Order("book_follower.created_at DESC").
		Offset(offset).Limit(pageSize).
		Find(&users).Error
	if err != nil {
		return nil, 0, err
	}
	return users, total, nil
}

// UnfollowAllForUser removes every book-follow row where user_id =
// userID. Used on account deletion to keep the follow graph consistent.
func (r *gormRepository) UnfollowAllForUser(ctx context.Context, userID string) error {
	return r.db.WithContext(ctx).
		Where("user_id = ?", userID).
		Delete(&BookFollow{}).Error
}

// UnfollowAllForBook removes every book-follow row where book_id =
// bookID. Used on book deletion so the join table doesn't accumulate
// dangling references.
func (r *gormRepository) UnfollowAllForBook(ctx context.Context, bookID string) error {
	return r.db.WithContext(ctx).
		Where("book_id = ?", bookID).
		Delete(&BookFollow{}).Error
}

// isDuplicateKeyErr returns true if err is a unique-constraint violation.
// We check both gorm.ErrDuplicatedKey (set when the gorm translator
// matched) and a string fallback for older drivers / raw error messages
// surfaced by the postgres driver.
func isDuplicateKeyErr(err error) bool {
	if err == nil {
		return false
	}
	if errors.Is(err, gorm.ErrDuplicatedKey) {
		return true
	}
	msg := err.Error()
	return strings.Contains(msg, "UNIQUE constraint failed") ||
		strings.Contains(msg, "Duplicate entry") ||
		strings.Contains(msg, "duplicate key value")
}

// clampPaging normalises page / pageSize to safe bounds.
func clampPaging(page, pageSize int) (int, int) {
	if page < 1 {
		page = 1
	}
	if pageSize < 1 {
		pageSize = defaultPageSize
	}
	if pageSize > maxPageSize {
		pageSize = maxPageSize
	}
	return page, pageSize
}

// defaultPageSize and maxPageSize bound pagination across List methods
// in this package.
const (
	defaultPageSize = 20
	maxPageSize     = 100
)
