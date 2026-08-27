// Package bookcomment — repo.go implements the Repository interface over GORM.
package bookcomment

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

// Repository is the persistence contract for book comments.
type Repository interface {
        Create(ctx context.Context, c *BookComment) error
        FindByID(ctx context.Context, id string) (*BookComment, error)
        Delete(ctx context.Context, id string) error
        ListByBook(ctx context.Context, bookID string, page, pageSize int) ([]BookComment, int64, error)
        CountByBook(ctx context.Context, bookID string) (int64, error)
        DeleteAllForUser(ctx context.Context, userID string) error
        DeleteAllForBook(ctx context.Context, bookID string) error
        ListReplies(ctx context.Context, bookID, parentID string, page, pageSize int) ([]BookComment, int64, error)
        FindRootID(ctx context.Context, commentID string) (string, error)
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

func (r *gormRepository) Create(ctx context.Context, c *BookComment) error {
        if err := r.db.WithContext(ctx).Create(c).Error; err != nil {
                if isDuplicateKeyErr(err) {
                        return utils.ErrConflict
                }
                return err
        }
        return nil
}

func (r *gormRepository) FindByID(ctx context.Context, id string) (*BookComment, error) {
        var comment BookComment
        if err := r.db.WithContext(ctx).First(&comment, "id = ?", id).Error; err != nil {
                if errors.Is(err, gorm.ErrRecordNotFound) {
                        return nil, utils.ErrNotFound
                }
                return nil, err
        }
        return &comment, nil
}

func (r *gormRepository) Delete(ctx context.Context, id string) error {
        result := r.db.WithContext(ctx).Delete(&BookComment{}, "id = ?", id)
        if result.Error != nil {
                return result.Error
        }
        if result.RowsAffected == 0 {
                return utils.ErrNotFound
        }
        return nil
}

func (r *gormRepository) ListByBook(ctx context.Context, bookID string, page, pageSize int) ([]BookComment, int64, error) {
        page, pageSize = clampPaging(page, pageSize)
        var comments []BookComment
        var total int64
        db := r.db.WithContext(ctx).Model(&BookComment{}).Where("book_id = ? AND parent_id IS NULL", bookID)
        if err := db.Count(&total).Error; err != nil {
                return nil, 0, err
        }
        offset := (page - 1) * pageSize
        if err := db.Order("created_at DESC").Offset(offset).Limit(pageSize).Find(&comments).Error; err != nil {
                return nil, 0, err
        }
        return comments, total, nil
}

func (r *gormRepository) CountByBook(ctx context.Context, bookID string) (int64, error) {
        var n int64
        if err := r.db.WithContext(ctx).Model(&BookComment{}).
                Where("book_id = ?", bookID).Count(&n).Error; err != nil {
                return 0, err
        }
        return n, nil
}

func (r *gormRepository) DeleteAllForUser(ctx context.Context, userID string) error {
        return r.db.WithContext(ctx).Where("user_id = ?", userID).Delete(&BookComment{}).Error
}

func (r *gormRepository) DeleteAllForBook(ctx context.Context, bookID string) error {
        return r.db.WithContext(ctx).Where("book_id = ?", bookID).Delete(&BookComment{}).Error
}

// ListReplies returns ALL descendants of parentID (depth 1, 2, 3, ...)
// using a recursive CTE. Ordered chronologically (oldest first).
// Frontend should rebuild the tree from the flat list using parent_id.
func (r *gormRepository) ListReplies(ctx context.Context, bookID, parentID string, page, pageSize int) ([]BookComment, int64, error) {
    page, pageSize = clampPaging(page, pageSize)
    offset := (page - 1) * pageSize

    // Single recursive query — fetch all descendants + total count via window function
    query := `
        WITH RECURSIVE thread AS (
            -- Anchor: direct children of parentID
            SELECT * FROM book_comments
            WHERE book_id = ? AND parent_id = ? AND deleted_at IS NULL

            UNION ALL

            -- Recursive: children of any thread member
            SELECT c.* FROM book_comments c
            INNER JOIN thread t ON c.parent_id = t.id
            WHERE c.deleted_at IS NULL
        )
        SELECT *, COUNT(*) OVER () AS total_count
        FROM thread
        ORDER BY created_at ASC
        LIMIT ? OFFSET ?
    `

    type row struct {
        BookComment
        TotalCount int64 `gorm:"column:total_count"`
    }
    var rows []row
    if err := r.db.WithContext(ctx).Raw(query, bookID, parentID, pageSize, offset).Scan(&rows).Error; err != nil {
        return nil, 0, err
    }

    var total int64
    comments := make([]BookComment, 0, len(rows))
    for i := range rows {
        if i == 0 {
            total = rows[i].TotalCount
        }
        comments = append(comments, rows[i].BookComment)
    }
    return comments, total, nil
}

// FindRootID traverses the parent chain from commentID up to the root (parent_id IS NULL)
// and returns the root comment ID. Used when flattening over-depth replies.
func (r *gormRepository) FindRootID(ctx context.Context, commentID string) (string, error) {
        currentID := commentID
        for {
                var comment BookComment
                if err := r.db.WithContext(ctx).Select("id, parent_id").First(&comment, "id = ?", currentID).Error; err != nil {
                        if errors.Is(err, gorm.ErrRecordNotFound) {
                                return "", utils.ErrNotFound
                        }
                        return "", err
                }
                if comment.ParentID == nil || *comment.ParentID == "" {
                        return comment.ID, nil
                }
                currentID = *comment.ParentID
        }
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
        return r.db.WithContext(ctx).Model(&BookComment{}).Where("id = ?", id).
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
