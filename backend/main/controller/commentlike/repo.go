// Package commentlike — repo.go implements the Repository interface over GORM.
package commentlike

import (
        "context"
        "errors"
        "strings"

        "github.com/writwhit/backend/main/database"
        "github.com/writwhit/backend/main/utils"
        "gorm.io/gorm"
)

// Repository is the persistence contract for comment likes.
type Repository interface {
        Create(ctx context.Context, l *CommentLike) error
        Delete(ctx context.Context, userID, commentType, commentID string) error
        Exists(ctx context.Context, userID, commentType, commentID string) (bool, error)
        Count(ctx context.Context, commentType, commentID string) (int64, error)
        DeleteAllForUser(ctx context.Context, userID string) error
        DeleteAllForComment(ctx context.Context, commentType, commentID string) error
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

func (r *gormRepository) Create(ctx context.Context, l *CommentLike) error {
        // Check for a soft-deleted row first — Unscoped bypasses the
        // deleted_at IS NULL filter so we can restore instead of insert.
        var existing CommentLike
        err := r.db.WithContext(ctx).Unscoped().
                Where("user_id = ? AND comment_type = ? AND comment_id = ?",
                        l.UserID, l.CommentType, l.CommentID).
                First(&existing).Error
        if err == nil {
                // Soft-deleted row found — restore it.
                return r.db.WithContext(ctx).Unscoped().
                        Model(&CommentLike{}).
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

func (r *gormRepository) Delete(ctx context.Context, userID, commentType, commentID string) error {
        return r.db.WithContext(ctx).
                Where("user_id = ? AND comment_type = ? AND comment_id = ?", userID, commentType, commentID).
                Delete(&CommentLike{}).Error
}

func (r *gormRepository) Exists(ctx context.Context, userID, commentType, commentID string) (bool, error) {
        var n int64
        if err := r.db.WithContext(ctx).Model(&CommentLike{}).
                Where("user_id = ? AND comment_type = ? AND comment_id = ?", userID, commentType, commentID).
                Count(&n).Error; err != nil {
                return false, err
        }
        return n > 0, nil
}

func (r *gormRepository) Count(ctx context.Context, commentType, commentID string) (int64, error) {
        var n int64
        if err := r.db.WithContext(ctx).Model(&CommentLike{}).
                Where("comment_type = ? AND comment_id = ?", commentType, commentID).
                Count(&n).Error; err != nil {
                return 0, err
        }
        return n, nil
}

func (r *gormRepository) DeleteAllForUser(ctx context.Context, userID string) error {
        return r.db.WithContext(ctx).Where("user_id = ?", userID).Delete(&CommentLike{}).Error
}

func (r *gormRepository) DeleteAllForComment(ctx context.Context, commentType, commentID string) error {
        return r.db.WithContext(ctx).
                Where("comment_type = ? AND comment_id = ?", commentType, commentID).
                Delete(&CommentLike{}).Error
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
