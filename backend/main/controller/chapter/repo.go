// Package chapter — repo.go implements the repository pattern for the
// Chapter model.
package chapter

import (
        "context"
        "errors"

        "github.com/writwhit/backend/main/database"
        "github.com/writwhit/backend/main/utils"
        "gorm.io/gorm"
)

// Repository is the persistence contract for the Chapter aggregate.
type Repository interface {
        // Create inserts a new chapter. The ChapterCount column on the parent
        // book is bumped separately by the service via the book repo.
        Create(ctx context.Context, chapter *Chapter) error
        // FindByID loads a chapter by primary key.
        FindByID(ctx context.Context, id string) (*Chapter, error)
        // FindByBookID returns chapters belonging to bookID, paginated. When
        // includeDrafts is false, only Status=published chapters are returned.
        FindByBookID(ctx context.Context, bookID string, includeDrafts bool, page, pageSize int) ([]Chapter, int64, error)
        // FindByArcID returns chapters belonging to arcID, paginated.
        FindByArcID(ctx context.Context, arcID string, page, pageSize int) ([]Chapter, int64, error)
        // Update persists changes to an already-loaded chapter.
        Update(ctx context.Context, chapter *Chapter) error
        // Delete soft-deletes a chapter by id.
        Delete(ctx context.Context, id string) error
        // Reorder applies a batch of (chapterID, newOrder) updates in a single
        // transaction. Implementations should accept the map directly to avoid
        // N round-trips.
        Reorder(ctx context.Context, bookID string, orders map[string]int) error
        // UpdateWordCount sets the word_count column to words.
        UpdateWordCount(ctx context.Context, id string, words int) error
        // IncrementLikeCount atomically adjusts the Upvote_count column by delta
        // (+1 on upvote, -1 on remove upvote). Clamped at 0 to prevent negative counts.
        IncrementLikeCount(ctx context.Context, id string, delta int) error
        // IncrementCommentCount atomically adjusts the comment_count column by delta.
        // Clamped at 0 to prevent negative counts.
        IncrementCommentCount(ctx context.Context, id string, delta int) error
        // CountByBookID returns the number of (non-deleted) chapters in bookID.
        CountByBookID(ctx context.Context, bookID string) (int64, error)
        // ExistsByTitleInBook reports whether a chapter with the given title
        // already exists in the given book (case-insensitive). excludeID is the
        // chapter ID to exclude from the check (used during Update). Pass "" on
        // Create.
        ExistsByTitleInBook(ctx context.Context, bookID, title string, excludeID string) (bool, error)
}

// gormRepository is the production Repository backed by gorm.
type gormRepository struct {
        db *gorm.DB
}

// NewRepository builds a gormRepository. db may be nil, in which case
// database.GetDB() is used.
func NewRepository(db *gorm.DB) Repository {
        if db == nil {
                db = database.GetDB()
        }
        return &gormRepository{db: db}
}

// Create inserts chapter.
func (r *gormRepository) Create(ctx context.Context, chapter *Chapter) error {
        return r.db.WithContext(ctx).Create(chapter).Error
}

// FindByID loads a chapter by id.
func (r *gormRepository) FindByID(ctx context.Context, id string) (*Chapter, error) {
        var ch Chapter
        if err := r.db.WithContext(ctx).First(&ch, "id = ?", id).Error; err != nil {
                if errors.Is(err, gorm.ErrRecordNotFound) {
                        return nil, utils.ErrNotFound
                }
                return nil, err
        }
        return &ch, nil
}

// FindByBookID returns chapters in bookID, ordered by `order` asc then
// created_at asc. When includeDrafts is false, only published chapters are
// returned (drafts / archived are hidden from public views).
func (r *gormRepository) FindByBookID(ctx context.Context, bookID string, includeDrafts bool, page, pageSize int) ([]Chapter, int64, error) {
        page, pageSize = clampPaging(page, pageSize)
        var chapters []Chapter
        var total int64
        db := r.db.WithContext(ctx).Model(&Chapter{}).Where("book_id = ?", bookID)
        if !includeDrafts {
                db = db.Where("status = ?", StatusPublished)
        }
        if err := db.Count(&total).Error; err != nil {
                return nil, 0, err
        }
        offset := (page - 1) * pageSize
        if err := db.Order("\"order\" ASC, created_at ASC").Offset(offset).Limit(pageSize).Find(&chapters).Error; err != nil {
                return nil, 0, err
        }
        return chapters, total, nil
}

// FindByArcID returns chapters belonging to arcID, paginated.
func (r *gormRepository) FindByArcID(ctx context.Context, arcID string, page, pageSize int) ([]Chapter, int64, error) {
        page, pageSize = clampPaging(page, pageSize)
        var chapters []Chapter
        var total int64
        db := r.db.WithContext(ctx).Model(&Chapter{}).Where("arc_id = ?", arcID)
        if err := db.Count(&total).Error; err != nil {
                return nil, 0, err
        }
        offset := (page - 1) * pageSize
        if err := db.Order("\"order\" ASC, created_at ASC").Offset(offset).Limit(pageSize).Find(&chapters).Error; err != nil {
                return nil, 0, err
        }
        return chapters, total, nil
}

// Update persists chapter.
func (r *gormRepository) Update(ctx context.Context, chapter *Chapter) error {
        return r.db.WithContext(ctx).Save(chapter).Error
}

// Delete soft-deletes by id.
func (r *gormRepository) Delete(ctx context.Context, id string) error {
        if err := r.db.WithContext(ctx).Delete(&Chapter{}, "id = ?", id).Error; err != nil {
                if errors.Is(err, gorm.ErrRecordNotFound) {
                        return utils.ErrNotFound
                }
                return err
        }
        return nil
}

// Reorder applies a batch of order updates in a single transaction.
// Chapter IDs not present in orders are left untouched.
func (r *gormRepository) Reorder(ctx context.Context, bookID string, orders map[string]int) error {
        return r.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
                for chID, newOrder := range orders {
                        if err := tx.Model(&Chapter{}).
                                Where("id = ? AND book_id = ?", chID, bookID).
                                UpdateColumn("\"order\"", newOrder).Error; err != nil {
                                return err
                        }
                }
                return nil
        })
}

// UpdateWordCount sets the word_count column.
func (r *gormRepository) UpdateWordCount(ctx context.Context, id string, words int) error {
        return r.db.WithContext(ctx).Model(&Chapter{}).Where("id = ?", id).
                UpdateColumn("word_count", words).Error
}

// IncrementLikeCount atomically adjusts the Upvote_count column by delta.
// Clamped at 0 via GREATEST to prevent negative counts.
func (r *gormRepository) IncrementLikeCount(ctx context.Context, id string, delta int) error {
        return r.db.WithContext(ctx).Model(&Chapter{}).Where("id = ?", id).
                UpdateColumn("upvote_count", gorm.Expr("GREATEST(upvote_count + ?, 0)", delta)).Error
}

// IncrementCommentCount atomically adjusts the comment_count column by delta.
// Clamped at 0 via GREATEST to prevent negative counts.
func (r *gormRepository) IncrementCommentCount(ctx context.Context, id string, delta int) error {
        return r.db.WithContext(ctx).Model(&Chapter{}).Where("id = ?", id).
                UpdateColumn("comment_count", gorm.Expr("GREATEST(comment_count + ?, 0)", delta)).Error
}

// CountByBookID returns the chapter count for bookID.
func (r *gormRepository) CountByBookID(ctx context.Context, bookID string) (int64, error) {
        var n int64
        if err := r.db.WithContext(ctx).Model(&Chapter{}).Where("book_id = ?", bookID).Count(&n).Error; err != nil {
                return 0, err
        }
        return n, nil
}

// ExistsByTitleInBook reports whether a chapter with the given title already
// exists in the given book. Case-insensitive (LOWER(title) = LOWER(?)) so
// "Chapter 1" and "chapter 1" are treated as duplicates. excludeID lets
// Update skip the chapter's own row.
func (r *gormRepository) ExistsByTitleInBook(ctx context.Context, bookID, title string, excludeID string) (bool, error) {
        if title == "" {
                return false, nil
        }
        q := r.db.WithContext(ctx).Model(&Chapter{}).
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

const (
        defaultPageSize = 20
        maxPageSize     = 100
)
