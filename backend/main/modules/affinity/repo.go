// Package affinity — repo.go: persistence for user_tag_affinity + user_category_affinity.
// Write side: IncrementTags/IncrementCategories (atomic upsert via ON CONFLICT
// DO UPDATE — single SQL per call, no transaction needed).
// Read side: GetTagAffinity/GetCategoryAffinity (returns map[id]affinity
// for fast lookup in the hybrid formula).
package affinity

import (
	"context"

	"github.com/writwhit/backend/main/database"
	"gorm.io/gorm"
	"gorm.io/gorm/clause"
)

type Repository interface {
	// IncrementTags atomically adds delta to the affinity of each (userID, tagID)
	// pair. Uses ON CONFLICT DO UPDATE so missing rows are inserted, existing
	// rows are incremented — single SQL statement, no transaction needed.
	IncrementTags(ctx context.Context, userID string, tagIDs []string, delta float64) error
	// IncrementCategories is the category equivalent.
	IncrementCategories(ctx context.Context, userID string, categoryIDs []string, delta float64) error

	// GetTagAffinity returns map[tagID]affinity for the user. Only positive
	// affinities are returned (negative affinities are tracked but not surfaced
	// — they suppress recommendations via the hybrid formula naturally).
	GetTagAffinity(ctx context.Context, userID string) (map[string]float64, error)
	// GetCategoryAffinity returns map[categoryID]affinity.
	GetCategoryAffinity(ctx context.Context, userID string) (map[string]float64, error)

	// DeleteAllForUser cascades on account deletion (called by wrapDeleteAccount).
	DeleteAllForUser(ctx context.Context, userID string) error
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

// IncrementTags upserts each (userID, tagID) pair, adding delta to affinity.
// The ON CONFLICT clause matches the composite PK and updates the affinity
// column atomically. Empty tagIDs = no-op.
func (r *gormRepository) IncrementTags(ctx context.Context, userID string, tagIDs []string, delta float64) error {
	if len(tagIDs) == 0 || userID == "" {
		return nil
	}
	rows := make([]*UserTagAffinity, 0, len(tagIDs))
	for _, tagID := range tagIDs {
		rows = append(rows, &UserTagAffinity{UserID: userID, TagID: tagID, Affinity: delta})
	}
	return r.db.WithContext(ctx).Clauses(clause.OnConflict{
		Columns: []clause.Column{{Name: "user_id"}, {Name: "tag_id"}},
		DoUpdates: clause.Assignments(map[string]interface{}{
			"affinity":   gorm.Expr("user_tag_affinity.affinity + ?", delta),
			"updated_at": gorm.Expr("NOW()"),
		}),
	}).Create(&rows).Error
}

func (r *gormRepository) IncrementCategories(ctx context.Context, userID string, categoryIDs []string, delta float64) error {
	if len(categoryIDs) == 0 || userID == "" {
		return nil
	}
	rows := make([]*UserCategoryAffinity, 0, len(categoryIDs))
	for _, catID := range categoryIDs {
		rows = append(rows, &UserCategoryAffinity{UserID: userID, CategoryID: catID, Affinity: delta})
	}
	return r.db.WithContext(ctx).Clauses(clause.OnConflict{
		Columns: []clause.Column{{Name: "user_id"}, {Name: "category_id"}},
		DoUpdates: clause.Assignments(map[string]interface{}{
			"affinity":   gorm.Expr("user_category_affinity.affinity + ?", delta),
			"updated_at": gorm.Expr("NOW()"),
		}),
	}).Create(&rows).Error
}

func (r *gormRepository) GetTagAffinity(ctx context.Context, userID string) (map[string]float64, error) {
	out := make(map[string]float64)
	if userID == "" {
		return out, nil
	}
	var rows []UserTagAffinity
	if err := r.db.WithContext(ctx).
		Where("user_id = ? AND affinity > 0", userID).
		Find(&rows).Error; err != nil {
		return nil, err
	}
	for _, r := range rows {
		out[r.TagID] = r.Affinity
	}
	return out, nil
}

func (r *gormRepository) GetCategoryAffinity(ctx context.Context, userID string) (map[string]float64, error) {
	out := make(map[string]float64)
	if userID == "" {
		return out, nil
	}
	var rows []UserCategoryAffinity
	if err := r.db.WithContext(ctx).
		Where("user_id = ? AND affinity > 0", userID).
		Find(&rows).Error; err != nil {
		return nil, err
	}
	for _, r := range rows {
		out[r.CategoryID] = r.Affinity
	}
	return out, nil
}

func (r *gormRepository) DeleteAllForUser(ctx context.Context, userID string) error {
	if err := r.db.WithContext(ctx).Where("user_id = ?", userID).Delete(&UserTagAffinity{}).Error; err != nil {
		return err
	}
	return r.db.WithContext(ctx).Where("user_id = ?", userID).Delete(&UserCategoryAffinity{}).Error
}
