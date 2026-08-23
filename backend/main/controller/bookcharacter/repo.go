// Package bookcharacter — repo.go implements the repository pattern for the
// BookCharacter model. The Repository interface decouples the service layer
// from gorm so the service can be unit-tested with a fake. The
// gormRepository struct is the production implementation; NewRepository
// accepts an optional *gorm.DB (falling back to database.GetDB() when nil).
package bookcharacter

import (
	"context"
	"errors"

	"github.com/writwhit/backend/main/database"
	"github.com/writwhit/backend/main/utils"
	"gorm.io/gorm"
)

// Repository is the persistence contract for the BookCharacter aggregate.
type Repository interface {
	// Create inserts a new character.
	Create(ctx context.Context, c *BookCharacter) error
	// FindByID loads a character by primary key. Returns utils.ErrNotFound
	// when the character does not exist or has been soft-deleted.
	FindByID(ctx context.Context, id string) (*BookCharacter, error)
	// FindByBookID returns all characters in bookID, ordered by created_at ASC.
	FindByBookID(ctx context.Context, bookID string) ([]BookCharacter, error)
	// Update persists changes to an already-loaded character (full-record save).
	Update(ctx context.Context, c *BookCharacter) error
	// Delete soft-deletes a character by id. Idempotent.
	Delete(ctx context.Context, id string) error
	// ExistsByNameInBook reports whether a character with the given name
	// already exists in the given book (case-insensitive). excludeID is the
	// character ID to exclude from the check (used during Update). Pass ""
	// on Create.
	ExistsByNameInBook(ctx context.Context, bookID, name string, excludeID string) (bool, error)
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

// Create inserts c.
func (r *gormRepository) Create(ctx context.Context, c *BookCharacter) error {
	return r.db.WithContext(ctx).Create(c).Error
}

// FindByID loads a character by id.
func (r *gormRepository) FindByID(ctx context.Context, id string) (*BookCharacter, error) {
	var c BookCharacter
	if err := r.db.WithContext(ctx).First(&c, "id = ?", id).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, utils.ErrNotFound
		}
		return nil, err
	}
	return &c, nil
}

// FindByBookID returns all characters in bookID. Pagination is intentionally
// omitted — books rarely have more than a handful of main characters and the
// client needs them all for the character sidebar / cast list.
func (r *gormRepository) FindByBookID(ctx context.Context, bookID string) ([]BookCharacter, error) {
	var chars []BookCharacter
	if err := r.db.WithContext(ctx).Where("book_id = ?", bookID).
		Order("created_at ASC").Find(&chars).Error; err != nil {
		return nil, err
	}
	return chars, nil
}

// Update persists c. gorm's Save updates all columns (including zero values),
// so callers should load the record first, mutate the fields they want to
// change, then call Update.
func (r *gormRepository) Update(ctx context.Context, c *BookCharacter) error {
	return r.db.WithContext(ctx).Save(c).Error
}

// Delete soft-deletes by id. Idempotent.
func (r *gormRepository) Delete(ctx context.Context, id string) error {
	if err := r.db.WithContext(ctx).Delete(&BookCharacter{}, "id = ?", id).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return utils.ErrNotFound
		}
		return err
	}
	return nil
}

// ExistsByNameInBook reports whether a character with the given name already
// exists in the given book. Case-insensitive (LOWER(name) = LOWER(?)) so
// "Alice" and "alice" are treated as duplicates. excludeID lets Update skip
// the character's own row.
func (r *gormRepository) ExistsByNameInBook(ctx context.Context, bookID, name string, excludeID string) (bool, error) {
	if name == "" {
		return false, nil
	}
	q := r.db.WithContext(ctx).Model(&BookCharacter{}).
		Where("book_id = ? AND LOWER(name) = LOWER(?)", bookID, name)
	if excludeID != "" {
		q = q.Where("id <> ?", excludeID)
	}
	var n int64
	if err := q.Count(&n).Error; err != nil {
		return false, err
	}
	return n > 0, nil
}
