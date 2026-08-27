// Package chapterupvote — repo.go implements the Repository interface over GORM.
package chapterupvote

import (
        "context"
        "errors"
        "strings"

        "github.com/writwhit/backend/main/database"
        "github.com/writwhit/backend/main/utils"
        "gorm.io/gorm"
)

// Repository is the persistence contract for chapter upvotes.
type Repository interface {
        Create(ctx context.Context, l *ChapterUpvote) error
        Delete(ctx context.Context, userID, chapterID string) error
        Exists(ctx context.Context, userID, chapterID string) (bool, error)
        Count(ctx context.Context, chapterID string) (int64, error)
        DeleteAllForUser(ctx context.Context, userID string) error
        DeleteAllForChapter(ctx context.Context, chapterID string) error
}

// gormRepository implements Repository over *gorm.DB.
type gormRepository struct {
        db *gorm.DB
}

// NewRepository builds a Repository. db may be nil — falls back to database.GetDB().
func NewRepository(db *gorm.DB) Repository {
        if db == nil {
                db = database.GetDB()
        }
        return &gormRepository{db: db}
}

func (r *gormRepository) Create(ctx context.Context, l *ChapterUpvote) error {
        // Check for a soft-deleted row first — Unscoped bypasses the
        // deleted_at IS NULL filter so we can restore instead of insert.
        var existing ChapterUpvote
        err := r.db.WithContext(ctx).Unscoped().
                Where("user_id = ? AND chapter_id = ?", l.UserID, l.ChapterID).
                First(&existing).Error
        if err == nil {
                // Soft-deleted row found — restore it.
                return r.db.WithContext(ctx).Unscoped().
                        Model(&ChapterUpvote{}).
                        Where("id = ?", existing.ID).
                        Update("deleted_at", nil).Error
        }
        if !errors.Is(err, gorm.ErrRecordNotFound) {
                return err
        }
        if err := r.db.WithContext(ctx).Create(l).Error; err != nil {
                if isDuplicateKeyErr(err) {
                        return utils.ErrConflict
                }
                return err
        }
        return nil
}

func (r *gormRepository) Delete(ctx context.Context, userID, chapterID string) error {
        return r.db.WithContext(ctx).
                Where("user_id = ? AND chapter_id = ?", userID, chapterID).
                Delete(&ChapterUpvote{}).Error
}

func (r *gormRepository) Exists(ctx context.Context, userID, chapterID string) (bool, error) {
        var n int64
        if err := r.db.WithContext(ctx).Model(&ChapterUpvote{}).
                Where("user_id = ? AND chapter_id = ?", userID, chapterID).
                Count(&n).Error; err != nil {
                return false, err
        }
        return n > 0, nil
}

func (r *gormRepository) Count(ctx context.Context, chapterID string) (int64, error) {
        var n int64
        if err := r.db.WithContext(ctx).Model(&ChapterUpvote{}).
                Where("chapter_id = ?", chapterID).Count(&n).Error; err != nil {
                return 0, err
        }
        return n, nil
}

func (r *gormRepository) DeleteAllForUser(ctx context.Context, userID string) error {
        return r.db.WithContext(ctx).Where("user_id = ?", userID).Delete(&ChapterUpvote{}).Error
}

func (r *gormRepository) DeleteAllForChapter(ctx context.Context, chapterID string) error {
        return r.db.WithContext(ctx).Where("chapter_id = ?", chapterID).Delete(&ChapterUpvote{}).Error
}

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
