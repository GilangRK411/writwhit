// Package category — repo.go defines the Repository interface + GORM impl.
package category

import (
        "context"

        "github.com/writwhit/backend/main/database"
        "gorm.io/gorm"
)

// Repository is the persistence contract for categories.
type Repository interface {
        Create(ctx context.Context, c *Category) error
        FindByID(ctx context.Context, id string) (*Category, error)
        FindBySlug(ctx context.Context, slug string) (*Category, error)
        FindByName(ctx context.Context, name string) (*Category, error)
        List(ctx context.Context, activeOnly bool) ([]Category, error)
        Update(ctx context.Context, c *Category) error
        Delete(ctx context.Context, id string) error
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

func (r *gormRepository) Create(ctx context.Context, c *Category) error {
        return r.db.WithContext(ctx).Create(c).Error
}

func (r *gormRepository) FindByID(ctx context.Context, id string) (*Category, error) {
        var c Category
        if err := r.db.WithContext(ctx).First(&c, "id = ?", id).Error; err != nil {
                return nil, err
        }
        return &c, nil
}

func (r *gormRepository) FindBySlug(ctx context.Context, slug string) (*Category, error) {
        var c Category
        if err := r.db.WithContext(ctx).First(&c, "slug = ?", slug).Error; err != nil {
                return nil, err
        }
        return &c, nil
}

func (r *gormRepository) FindByName(ctx context.Context, name string) (*Category, error) {
        var c Category
        if err := r.db.WithContext(ctx).First(&c, "name = ?", name).Error; err != nil {
                return nil, err
        }
        return &c, nil
}

func (r *gormRepository) List(ctx context.Context, activeOnly bool) ([]Category, error) {
        var cats []Category
        q := r.db.WithContext(ctx).Order("sort_order ASC, name ASC")
        if activeOnly {
                q = q.Where("is_active = ?", true)
        }
        if err := q.Find(&cats).Error; err != nil {
                return nil, err
        }
        return cats, nil
}

func (r *gormRepository) Update(ctx context.Context, c *Category) error {
        return r.db.WithContext(ctx).Save(c).Error
}

func (r *gormRepository) Delete(ctx context.Context, id string) error {
        return r.db.WithContext(ctx).Delete(&Category{}, "id = ?", id).Error
}

// IncrementUseCount atomically increments (or decrements when delta < 0) the
// use_count column. Uses SQL-side arithmetic so concurrent updates are safe.
func (r *gormRepository) IncrementUseCount(ctx context.Context, id string, delta int) error {
        return r.db.WithContext(ctx).Model(&Category{}).
                Where("id = ?", id).
                UpdateColumn("use_count", gorm.Expr("GREATEST(use_count + ?, 0)", delta)).
                Error
}
