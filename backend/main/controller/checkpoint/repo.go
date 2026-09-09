// Package checkpoint — repo.go implements the repository pattern for the
// ChapterCheckpoint aggregate.
package checkpoint

import (
        "context"
        "errors"

        "github.com/writwhit/backend/main/database"
        "github.com/writwhit/backend/main/utils"
        "gorm.io/gorm"
)

// Repository is the persistence contract for the ChapterCheckpoint aggregate.
type Repository interface {
        // Create inserts a new checkpoint.
        Create(ctx context.Context, cp *ChapterCheckpoint) error
        // FindByID loads a checkpoint by primary key.
        FindByID(ctx context.Context, id string) (*ChapterCheckpoint, error)
        // FindLatestByChapterID returns the most recent checkpoint for a chapter.
        FindLatestByChapterID(ctx context.Context, chapterID string) (*ChapterCheckpoint, error)
        // FindByChapterID returns checkpoints for a chapter, paginated, newest first.
        // When label is non-empty, results are filtered by the label column
        // ("auto" | "manual" | "restore"). Empty label = no filter (all labels).
        FindByChapterID(ctx context.Context, chapterID, label string, page, pageSize int) ([]ChapterCheckpoint, int64, error)
        // Delete hard-deletes a checkpoint by id.
        Delete(ctx context.Context, id string) error
}

// gormRepository is the production Repository backed by gorm.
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

// Create inserts cp.
func (r *gormRepository) Create(ctx context.Context, cp *ChapterCheckpoint) error {
        return r.db.WithContext(ctx).Create(cp).Error
}

// FindByID loads a checkpoint by id.
func (r *gormRepository) FindByID(ctx context.Context, id string) (*ChapterCheckpoint, error) {
        var cp ChapterCheckpoint
        if err := r.db.WithContext(ctx).First(&cp, "id = ?", id).Error; err != nil {
                if errors.Is(err, gorm.ErrRecordNotFound) {
                        return nil, utils.ErrNotFound
                }
                return nil, err
        }
        return &cp, nil
}

// FindLatestByChapterID returns the most recent checkpoint for chapterID.
func (r *gormRepository) FindLatestByChapterID(ctx context.Context, chapterID string) (*ChapterCheckpoint, error) {
        var cp ChapterCheckpoint
        if err := r.db.WithContext(ctx).
                Where("chapter_id = ?", chapterID).
                Order("created_at DESC").
                First(&cp).Error; err != nil {
                if errors.Is(err, gorm.ErrRecordNotFound) {
                        return nil, utils.ErrNotFound
                }
                return nil, err
        }
        return &cp, nil
}

// FindByChapterID returns checkpoints for chapterID, newest first, paginated.
// When label is non-empty, results are filtered by the label column.
func (r *gormRepository) FindByChapterID(ctx context.Context, chapterID, label string, page, pageSize int) ([]ChapterCheckpoint, int64, error) {
        page, pageSize = clampPaging(page, pageSize)
        var checkpoints []ChapterCheckpoint
        var total int64
        db := r.db.WithContext(ctx).Model(&ChapterCheckpoint{}).Where("chapter_id = ?", chapterID)
        if label != "" {
                db = db.Where("label = ?", label)
        }
        if err := db.Count(&total).Error; err != nil {
                return nil, 0, err
        }
        offset := (page - 1) * pageSize
        if err := db.Order("created_at DESC").Offset(offset).Limit(pageSize).Find(&checkpoints).Error; err != nil {
                return nil, 0, err
        }
        return checkpoints, total, nil
}

// Delete removes a checkpoint by id (hard delete, no soft-delete column).
func (r *gormRepository) Delete(ctx context.Context, id string) error {
        result := r.db.WithContext(ctx).Delete(&ChapterCheckpoint{}, "id = ?", id)
        if result.Error != nil {
                return result.Error
        }
        if result.RowsAffected == 0 {
                return utils.ErrNotFound
        }
        return nil
}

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

const (
        defaultPageSize = 20
        maxPageSize     = 50
)