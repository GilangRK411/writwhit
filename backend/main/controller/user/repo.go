// Package user — repo.go implements the repository pattern for the User
// model. The Repository interface decouples the service layer from gorm so
// the service can be unit-tested with a fake. The gormRepository struct is
// the production implementation; NewRepository accepts an optional *gorm.DB
// (falling back to database.GetDB() when nil) so callers don't have to
// thread the DB through every constructor.
package user

import (
	"context"
	"errors"
	"strings"

	"github.com/writwhit/backend/main/database"
	"github.com/writwhit/backend/main/utils"
	"gorm.io/gorm"
)

// Repository is the persistence contract for the User aggregate. All methods
// accept a context so callers can propagate cancellation / timeouts. Errors
// are returned as *utils.AppError where the failure mode maps cleanly to an
// HTTP code (NotFound for record-not-found, Conflict for duplicate keys).
type Repository interface {
	// Create inserts a new user. Returns utils.ErrConflict on duplicate
	// username or email.
	Create(ctx context.Context, user *User) error
	// FindByID loads a user by primary key. Returns utils.ErrNotFound when
	// the user does not exist or has been soft-deleted.
	FindByID(ctx context.Context, id string) (*User, error)
	// FindByEmail loads a user by email (case-sensitive — normalise upstream).
	FindByEmail(ctx context.Context, email string) (*User, error)
	// FindByUsername loads a user by username.
	FindByUsername(ctx context.Context, username string) (*User, error)
	// FindByDisplayName loads a user by display name.
	FindByDisplayName(ctx context.Context, displayName string) (*User, error)
	// Update persists changes to an already-loaded user (full-record save).
	Update(ctx context.Context, user *User) error
	// Delete soft-deletes the user (sets DeletedAt). Idempotent.
	Delete(ctx context.Context, id string) error
	// List returns a page of users ordered by created_at desc.
	List(ctx context.Context, page, pageSize int) ([]User, int64, error)
	// Search returns users whose username or display name matches query.
	Search(ctx context.Context, query string, page, pageSize int) ([]User, int64, error)
}

// gormRepository is the production Repository backed by gorm.
type gormRepository struct {
	db *gorm.DB
}

// NewRepository builds a gormRepository. db may be nil, in which case the
// package-level singleton database.GetDB() is used; this lets the wiring
// agent skip threading the DB through every constructor when the singleton
// has been initialised via database.Connect.
func NewRepository(db *gorm.DB) Repository {
	if db == nil {
		db = database.GetDB()
	}
	return &gormRepository{db: db}
}

// Create inserts user. Duplicate-key violations (unique index on username /
// email) are translated to utils.ErrConflict so the service can surface a
// 409 to the client rather than a 500.
func (r *gormRepository) Create(ctx context.Context, user *User) error {
	if err := r.db.WithContext(ctx).Create(user).Error; err != nil {
		if isDuplicateKeyErr(err) {
			return utils.ErrConflict
		}
		return err
	}
	return nil
}

// FindByID loads a user by primary key.
func (r *gormRepository) FindByID(ctx context.Context, id string) (*User, error) {
	var u User
	if err := r.db.WithContext(ctx).First(&u, "id = ?", id).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, utils.ErrNotFound
		}
		return nil, err
	}
	return &u, nil
}

// FindByEmail loads a user by email.
func (r *gormRepository) FindByEmail(ctx context.Context, email string) (*User, error) {
	var u User
	if err := r.db.WithContext(ctx).Where("email = ?", email).First(&u).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, utils.ErrNotFound
		}
		return nil, err
	}
	return &u, nil
}

// FindByUsername loads a user by username.
func (r *gormRepository) FindByUsername(ctx context.Context, username string) (*User, error) {
	var u User
	if err := r.db.WithContext(ctx).Where("username = ?", username).First(&u).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, utils.ErrNotFound
		}
		return nil, err
	}
	return &u, nil
}

// FindByDisplayName loads a user by display name.
func (r *gormRepository) FindByDisplayName(ctx context.Context, displayName string) (*User, error) {
	var u User
	if err := r.db.WithContext(ctx).Where("display_name = ?", displayName).First(&u).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, utils.ErrNotFound
		}
		return nil, err
	}
	return &u, nil
}

// Update persists user. gorm's Save updates all columns (including zero
// values), so callers should load the record first, mutate the fields they
// want to change, then call Update.
func (r *gormRepository) Update(ctx context.Context, user *User) error {
	if err := r.db.WithContext(ctx).Save(user).Error; err != nil {
		if isDuplicateKeyErr(err) {
			return utils.ErrConflict
		}
		return err
	}
	return nil
}

// Delete soft-deletes the user (sets DeletedAt). Idempotent.
func (r *gormRepository) Delete(ctx context.Context, id string) error {
	if err := r.db.WithContext(ctx).Delete(&User{}, "id = ?", id).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return utils.ErrNotFound
		}
		return err
	}
	return nil
}

// List returns a page of users ordered by created_at desc. page is 1-indexed.
func (r *gormRepository) List(ctx context.Context, page, pageSize int) ([]User, int64, error) {
	if page < 1 {
		page = 1
	}
	if pageSize < 1 {
		pageSize = defaultPageSize
	}
	if pageSize > maxPageSize {
		pageSize = maxPageSize
	}
	var users []User
	var total int64
	if err := r.db.WithContext(ctx).Model(&User{}).Count(&total).Error; err != nil {
		return nil, 0, err
	}
	offset := (page - 1) * pageSize
	if err := r.db.WithContext(ctx).Order("created_at DESC").Offset(offset).Limit(pageSize).Find(&users).Error; err != nil {
		return nil, 0, err
	}
	return users, total, nil
}

// Search returns users whose username or display_name matches query (LIKE
// %query%). page is 1-indexed.
func (r *gormRepository) Search(ctx context.Context, query string, page, pageSize int) ([]User, int64, error) {
	if page < 1 {
		page = 1
	}
	if pageSize < 1 {
		pageSize = defaultPageSize
	}
	if pageSize > maxPageSize {
		pageSize = maxPageSize
	}
	pattern := "%" + query + "%"
	var users []User
	var total int64
	db := r.db.WithContext(ctx).Model(&User{}).Where("username LIKE ? OR display_name LIKE ?", pattern, pattern)
	if err := db.Count(&total).Error; err != nil {
		return nil, 0, err
	}
	offset := (page - 1) * pageSize
	if err := db.Order("created_at DESC").Offset(offset).Limit(pageSize).Find(&users).Error; err != nil {
		return nil, 0, err
	}
	return users, total, nil
}

// isDuplicateKeyErr returns true if err represents a unique-constraint
// violation. We check both gorm.ErrDuplicatedKey (set when the gorm sqlite
// translator matched) and a string fallback for older drivers.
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

// defaultPageSize and maxPageSize bound pagination across all List / Search
// methods in this package.
const (
	defaultPageSize = 20
	maxPageSize     = 100
)
