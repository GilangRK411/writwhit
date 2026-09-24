// Package preferences — repo.go: persistence for user_preferred_tags/categories.
// Write side: SetTags / SetCategories (delete-all + insert in one transaction =
// upsert semantics). Read side: GetTagIDs / GetCategoryIDs (fast PK scan),
// GetPreferences (joined with tags/categories for wire response).
package preferences

import (
	"context"

	"github.com/writwhit/backend/main/database"
	"gorm.io/gorm"
)

// PreferenceItem is the wire representation of a single preferred tag/category.
// Reused for both types since they share the same shape (id, slug, name).
type PreferenceItem struct {
	ID   string `gorm:"column:id" json:"id"`
	Slug string `gorm:"column:slug" json:"slug"`
	Name string `gorm:"column:name" json:"name"`
}

type Repository interface {
	// SetTags replaces ALL user's preferred tags with tagIDs. Atomic: delete
	// existing + insert new in one transaction. Empty tagIDs = clear all.
	SetTags(ctx context.Context, userID string, tagIDs []string) error
	// SetCategories replaces ALL user's preferred categories. Same semantics.
	SetCategories(ctx context.Context, userID string, categoryIDs []string) error

	// GetTagIDs returns the user's preferred tag IDs (no join — fast PK scan).
	GetTagIDs(ctx context.Context, userID string) ([]string, error)
	// GetCategoryIDs returns the user's preferred category IDs.
	GetCategoryIDs(ctx context.Context, userID string) ([]string, error)

	// GetPreferredTags returns joined tag rows (id, slug, name) for the user.
	GetPreferredTags(ctx context.Context, userID string) ([]PreferenceItem, error)
	// GetPreferredCategories returns joined category rows.
	GetPreferredCategories(ctx context.Context, userID string) ([]PreferenceItem, error)

	// DeleteAll clears both tables for a user (account deletion cleanup).
	DeleteAll(ctx context.Context, userID string) error
}

type gormRepository struct {
	db *gorm.DB
}

func NewRepository(db *gorm.DB) Repository {
	if db == nil {
		db = database.GetDB()
	}
	return &gormRepository{db: db}
}

func (r *gormRepository) SetTags(ctx context.Context, userID string, tagIDs []string) error {
	return r.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		if err := tx.Where("user_id = ?", userID).Delete(&UserPreferredTag{}).Error; err != nil {
			return err
		}
		if len(tagIDs) == 0 {
			return nil
		}
		rows := make([]*UserPreferredTag, 0, len(tagIDs))
		for _, id := range tagIDs {
			rows = append(rows, &UserPreferredTag{UserID: userID, TagID: id})
		}
		return tx.Create(&rows).Error
	})
}

func (r *gormRepository) SetCategories(ctx context.Context, userID string, categoryIDs []string) error {
	return r.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		if err := tx.Where("user_id = ?", userID).Delete(&UserPreferredCategory{}).Error; err != nil {
			return err
		}
		if len(categoryIDs) == 0 {
			return nil
		}
		rows := make([]*UserPreferredCategory, 0, len(categoryIDs))
		for _, id := range categoryIDs {
			rows = append(rows, &UserPreferredCategory{UserID: userID, CategoryID: id})
		}
		return tx.Create(&rows).Error
	})
}

func (r *gormRepository) GetTagIDs(ctx context.Context, userID string) ([]string, error) {
	var rows []UserPreferredTag
	if err := r.db.WithContext(ctx).Where("user_id = ?", userID).Find(&rows).Error; err != nil {
		return nil, err
	}
	ids := make([]string, 0, len(rows))
	for _, r := range rows {
		ids = append(ids, r.TagID)
	}
	return ids, nil
}

func (r *gormRepository) GetCategoryIDs(ctx context.Context, userID string) ([]string, error) {
	var rows []UserPreferredCategory
	if err := r.db.WithContext(ctx).Where("user_id = ?", userID).Find(&rows).Error; err != nil {
		return nil, err
	}
	ids := make([]string, 0, len(rows))
	for _, r := range rows {
		ids = append(ids, r.CategoryID)
	}
	return ids, nil
}

// GetPreferredTags joins user_preferred_tags with tags to return id/slug/name.
func (r *gormRepository) GetPreferredTags(ctx context.Context, userID string) ([]PreferenceItem, error) {
	var items []PreferenceItem
	err := r.db.WithContext(ctx).
		Table("user_preferred_tags AS u").
		Select("t.id, t.slug, t.name").
		Joins("JOIN book_tags t ON t.id = u.tag_id").
		Where("u.user_id = ?", userID).
		Find(&items).Error
	return items, err
}

// GetPreferredCategories joins user_preferred_categories with categories.
func (r *gormRepository) GetPreferredCategories(ctx context.Context, userID string) ([]PreferenceItem, error) {
	var items []PreferenceItem
	err := r.db.WithContext(ctx).
		Table("user_preferred_categories AS u").
		Select("c.id, c.slug, c.name").
		Joins("JOIN book_categories c ON c.id = u.category_id").
		Where("u.user_id = ?", userID).
		Find(&items).Error
	return items, err
}

func (r *gormRepository) DeleteAll(ctx context.Context, userID string) error {
	return r.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		if err := tx.Where("user_id = ?", userID).Delete(&UserPreferredTag{}).Error; err != nil {
			return err
		}
		return tx.Where("user_id = ?", userID).Delete(&UserPreferredCategory{}).Error
	})
}
