// Package paragraphcomment — repo.go implements the Repository interface over GORM.
package paragraphcomment

import (
        "context"
        "errors"
        "strings"

        "github.com/writwhit/backend/main/database"
        "github.com/writwhit/backend/main/utils"
        "gorm.io/gorm"
)

const (
        defaultPageSize = 20
        maxPageSize     = 100
)

// Repository is the persistence contract for paragraph comments.
type Repository interface {
        Create(ctx context.Context, c *ParagraphComment) error
        FindByID(ctx context.Context, id string) (*ParagraphComment, error)
        Delete(ctx context.Context, id string) error
        ListByParagraph(ctx context.Context, paragraphID string, page, pageSize int) ([]ParagraphComment, int64, error)
        CountByParagraph(ctx context.Context, paragraphID string) (int64, error)
        DeleteAllForUser(ctx context.Context, userID string) error
        DeleteAllForParagraph(ctx context.Context, paragraphID string) error
        ListReplies(ctx context.Context, paragraphID, parentID string, page, pageSize int) ([]ParagraphComment, int64, error)
        IncrementLikeCount(ctx context.Context, id string, delta int) error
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

func (r *gormRepository) Create(ctx context.Context, c *ParagraphComment) error {
        if err := r.db.WithContext(ctx).Create(c).Error; err != nil {
                if isDuplicateKeyErr(err) {
                        return utils.ErrConflict
                }
                return err
        }
        return nil
}

func (r *gormRepository) FindByID(ctx context.Context, id string) (*ParagraphComment, error) {
        var comment ParagraphComment
        if err := r.db.WithContext(ctx).First(&comment, "id = ?", id).Error; err != nil {
                if errors.Is(err, gorm.ErrRecordNotFound) {
                        return nil, utils.ErrNotFound
                }
                return nil, err
        }
        return &comment, nil
}

func (r *gormRepository) Delete(ctx context.Context, id string) error {
        result := r.db.WithContext(ctx).Delete(&ParagraphComment{}, "id = ?", id)
        if result.Error != nil {
                return result.Error
        }
        if result.RowsAffected == 0 {
                return utils.ErrNotFound
        }
        return nil
}

func (r *gormRepository) ListByParagraph(ctx context.Context, paragraphID string, page, pageSize int) ([]ParagraphComment, int64, error) {
        page, pageSize = clampPaging(page, pageSize)
        var comments []ParagraphComment
        var total int64
        db := r.db.WithContext(ctx).Model(&ParagraphComment{}).Where("paragraph_id = ? AND parent_id IS NULL", paragraphID)
        if err := db.Count(&total).Error; err != nil {
                return nil, 0, err
        }
        offset := (page - 1) * pageSize
        if err := db.Order("created_at DESC").Offset(offset).Limit(pageSize).Find(&comments).Error; err != nil {
                return nil, 0, err
        }
        return comments, total, nil
}

func (r *gormRepository) CountByParagraph(ctx context.Context, paragraphID string) (int64, error) {
        var n int64
        if err := r.db.WithContext(ctx).Model(&ParagraphComment{}).
                Where("paragraph_id = ?", paragraphID).Count(&n).Error; err != nil {
                return 0, err
        }
        return n, nil
}

func (r *gormRepository) DeleteAllForUser(ctx context.Context, userID string) error {
        return r.db.WithContext(ctx).Where("user_id = ?", userID).Delete(&ParagraphComment{}).Error
}

func (r *gormRepository) DeleteAllForParagraph(ctx context.Context, paragraphID string) error {
        return r.db.WithContext(ctx).Where("paragraph_id = ?", paragraphID).Delete(&ParagraphComment{}).Error
}

// ListReplies returns replies for a parent comment on paragraphID, paginated.
// Replies are ordered chronologically (oldest first) unlike top-level comments.
func (r *gormRepository) ListReplies(ctx context.Context, paragraphID, parentID string, page, pageSize int) ([]ParagraphComment, int64, error) {
        page, pageSize = clampPaging(page, pageSize)
        var comments []ParagraphComment
        var total int64
        db := r.db.WithContext(ctx).Model(&ParagraphComment{}).Where("paragraph_id = ? AND parent_id = ?", paragraphID, parentID)
        if err := db.Count(&total).Error; err != nil {
                return nil, 0, err
        }
        offset := (page - 1) * pageSize
        if err := db.Order("created_at ASC").Offset(offset).Limit(pageSize).Find(&comments).Error; err != nil {
                return nil, 0, err
        }
        return comments, total, nil
}

// clampPaging normalises page / pageSize.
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

// isDuplicateKeyErr reports whether err is a unique-constraint violation.
// IncrementLikeCount atomically adjusts the like_count column by delta.
// Clamped at 0 via GREATEST to prevent negative counts.
func (r *gormRepository) IncrementLikeCount(ctx context.Context, id string, delta int) error {
        return r.db.WithContext(ctx).Model(&ParagraphComment{}).Where("id = ?", id).
                UpdateColumn("like_count", gorm.Expr("GREATEST(like_count + ?, 0)", delta)).Error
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
