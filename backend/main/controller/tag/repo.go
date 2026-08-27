// Package tag — repo.go defines the Repository interface + GORM impl.
package tag

import (
        "context"

        "github.com/writwhit/backend/main/database"
        "gorm.io/gorm"
)

// Repository is the persistence contract for tags.
type Repository interface {
        Create(ctx context.Context, t *Tag) error
        FindByID(ctx context.Context, id string) (*Tag, error)
        FindBySlug(ctx context.Context, slug string) (*Tag, error)
        FindByName(ctx context.Context, name string) (*Tag, error)
        List(ctx context.Context, sort string, limit int) ([]Tag, error)
        Update(ctx context.Context, t *Tag) error
        Delete(ctx context.Context, id string) error
        // Search returns tags whose name matches query (case-insensitive LIKE),
        // ordered by use_count DESC then name ASC. limit caps the result (0 = no limit).
        Search(ctx context.Context, query string, limit int) ([]Tag, error)
        IncrementClickCount(ctx context.Context, id string) error
        IncrementUseCount(ctx context.Context, id string, delta int) error
}

// gormRepository implements Repository over *gorm.DB.
type gormRepository struct {
        db *gorm.DB
}

// NewRepository builds a Repository. db may be nil — it falls back to the
// package-level singleton populated by database.Connect.
func NewRepository(db *gorm.DB) Repository {
        if db == nil {
                db = database.GetDB()
        }
        return &gormRepository{db: db}
}

func (r *gormRepository) Create(ctx context.Context, t *Tag) error {
        return r.db.WithContext(ctx).Create(t).Error
}

func (r *gormRepository) FindByID(ctx context.Context, id string) (*Tag, error) {
        var t Tag
        if err := r.db.WithContext(ctx).First(&t, "id = ?", id).Error; err != nil {
                return nil, err
        }
        return &t, nil
}

func (r *gormRepository) FindBySlug(ctx context.Context, slug string) (*Tag, error) {
        var t Tag
        if err := r.db.WithContext(ctx).First(&t, "slug = ?", slug).Error; err != nil {
                return nil, err
        }
        return &t, nil
}

func (r *gormRepository) FindByName(ctx context.Context, name string) (*Tag, error) {
        var t Tag
        if err := r.db.WithContext(ctx).First(&t, "name = ?", name).Error; err != nil {
                return nil, err
        }
        return &t, nil
}

// List returns tags ordered by sort. Supported sort values: "click_count",
// "use_count", "name". limit caps the result count (0 = no limit).
func (r *gormRepository) List(ctx context.Context, sort string, limit int) ([]Tag, error) {
        var tags []Tag
        q := r.db.WithContext(ctx)
        switch sort {
        case "click_count":
                q = q.Order("click_count DESC, name ASC")
        case "use_count":
                q = q.Order("use_count DESC, name ASC")
        case "name":
                q = q.Order("name ASC")
        default:
                q = q.Order("use_count DESC, name ASC")
        }
        if limit > 0 {
                q = q.Limit(limit)
        }
        if err := q.Find(&tags).Error; err != nil {
                return nil, err
        }
        return tags, nil
}

func (r *gormRepository) Update(ctx context.Context, t *Tag) error {
        return r.db.WithContext(ctx).Save(t).Error
}

func (r *gormRepository) Delete(ctx context.Context, id string) error {
        return r.db.WithContext(ctx).Delete(&Tag{}, "id = ?", id).Error
}

func (r *gormRepository) Search(ctx context.Context, query string, limit int) ([]Tag, error) {
        var tags []Tag
        q := r.db.WithContext(ctx).Where("name ILIKE ?", "%"+query+"%").
                Order("use_count DESC, name ASC")
        if limit > 0 {
                q = q.Limit(limit)
        }
        if err := q.Find(&tags).Error; err != nil {
                return nil, err
        }
        return tags, nil
}

// IncrementClickCount atomically increments click_count by 1. Raw count —
// every click is recorded (no per-user dedup).
func (r *gormRepository) IncrementClickCount(ctx context.Context, id string) error {
        return r.db.WithContext(ctx).Model(&Tag{}).
                Where("id = ?", id).
                UpdateColumn("click_count", gorm.Expr("click_count + 1")).
                Error
}

// IncrementUseCount atomically increments (or decrements when delta < 0) the
// use_count column. Clamped at 0 to avoid negative counts on edge cases.
func (r *gormRepository) IncrementUseCount(ctx context.Context, id string, delta int) error {
        return r.db.WithContext(ctx).Model(&Tag{}).
                Where("id = ?", id).
                UpdateColumn("use_count", gorm.Expr("GREATEST(use_count + ?, 0)", delta)).
                Error
}
