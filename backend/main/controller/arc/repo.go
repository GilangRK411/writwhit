// Package arc — repo.go implements the repository pattern for the Arc model.
package arc

import (
        "context"
        "errors"

        "github.com/writwhit/backend/main/database"
        "github.com/writwhit/backend/main/utils"
        "gorm.io/gorm"
)

// Repository is the persistence contract for the Arc aggregate.
type Repository interface {
        // Create inserts a new arc.
        Create(ctx context.Context, arc *Arc) error
        // FindByID loads an arc by primary key.
        FindByID(ctx context.Context, id string) (*Arc, error)
        // FindByBookID returns all arcs in bookID, ordered by `order` asc.
        FindByBookID(ctx context.Context, bookID string) ([]Arc, error)
        // Update persists changes to an already-loaded arc.
        Update(ctx context.Context, arc *Arc) error
        // Delete soft-deletes an arc by id.
        Delete(ctx context.Context, id string) error
        // Reorder applies a batch of (arcID, newOrder) updates.
        Reorder(ctx context.Context, bookID string, orders map[string]int) error
        // CountChapters returns the number of chapters tagged with arcID.
        CountChapters(ctx context.Context, arcID string) (int64, error)
        // ExistsByTitleInBook reports whether an arc with the given title already
        // exists in the given book (case-insensitive). excludeID is the arc ID to
        // exclude from the check (used during Update). Pass "" on Create.
        ExistsByTitleInBook(ctx context.Context, bookID, title string, excludeID string) (bool, error)
}

// gormRepository is the production Repository.
type gormRepository struct {
        db *gorm.DB
}

// NewRepository builds a gormRepository. db may be nil.
func NewRepository(db *gorm.DB) Repository {
        if db == nil {
                db = database.GetDB()
        }
        return &gormRepository{db: db}
}

// Create inserts arc.
func (r *gormRepository) Create(ctx context.Context, arc *Arc) error {
        return r.db.WithContext(ctx).Create(arc).Error
}

// FindByID loads an arc by id.
func (r *gormRepository) FindByID(ctx context.Context, id string) (*Arc, error) {
        var a Arc
        if err := r.db.WithContext(ctx).First(&a, "id = ?", id).Error; err != nil {
                if errors.Is(err, gorm.ErrRecordNotFound) {
                        return nil, utils.ErrNotFound
                }
                return nil, err
        }
        return &a, nil
}

// FindByBookID returns all arcs in bookID. Pagination is intentionally
// omitted — books rarely have more than a handful of arcs and the client
// needs them all for the sidebar / chapter editor.
func (r *gormRepository) FindByBookID(ctx context.Context, bookID string) ([]Arc, error) {
        var arcs []Arc
        if err := r.db.WithContext(ctx).Where("book_id = ?", bookID).
                Order("\"order\" ASC, created_at ASC").Find(&arcs).Error; err != nil {
                return nil, err
        }
        return arcs, nil
}

// Update persists arc.
func (r *gormRepository) Update(ctx context.Context, arc *Arc) error {
        return r.db.WithContext(ctx).Save(arc).Error
}

// Delete soft-deletes by id.
func (r *gormRepository) Delete(ctx context.Context, id string) error {
        if err := r.db.WithContext(ctx).Delete(&Arc{}, "id = ?", id).Error; err != nil {
                if errors.Is(err, gorm.ErrRecordNotFound) {
                        return utils.ErrNotFound
                }
                return err
        }
        return nil
}

// Reorder applies a batch of order updates in a single transaction.
func (r *gormRepository) Reorder(ctx context.Context, bookID string, orders map[string]int) error {
        return r.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
                for aID, newOrder := range orders {
                        if err := tx.Model(&Arc{}).
                                Where("id = ? AND book_id = ?", aID, bookID).
                                UpdateColumn("\"order\"", newOrder).Error; err != nil {
                                return err
                        }
                }
                return nil
        })
}

// CountChapters returns the number of (non-deleted) chapters tagged with
// arcID. The chapter table is queried directly via a raw count — we add
// the deleted_at IS NULL clause manually because gorm doesn't apply the
// soft-delete filter when using Table("chapters") (it only does so with
// Model(&Chapter{}), which would force this package to import chapter).
func (r *gormRepository) CountChapters(ctx context.Context, arcID string) (int64, error) {
        var n int64
        if err := r.db.WithContext(ctx).Table("chapters").
                Where("arc_id = ? AND deleted_at IS NULL", arcID).Count(&n).Error; err != nil {
                return 0, err
        }
        return n, nil
}

// ExistsByTitleInBook reports whether an arc with the given title already
// exists in the given book. Case-insensitive (LOWER(title) = LOWER(?)) so
// "Arc 1" and "arc 1" are treated as duplicates. excludeID lets Update
// skip the arc's own row.
func (r *gormRepository) ExistsByTitleInBook(ctx context.Context, bookID, title string, excludeID string) (bool, error) {
        if title == "" {
                return false, nil
        }
        q := r.db.WithContext(ctx).Model(&Arc{}).
                Where("book_id = ? AND LOWER(title) = LOWER(?)", bookID, title)
        if excludeID != "" {
                q = q.Where("id <> ?", excludeID)
        }
        var n int64
        if err := q.Count(&n).Error; err != nil {
                return false, err
        }
        return n > 0, nil
}