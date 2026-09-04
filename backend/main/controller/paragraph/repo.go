// Package paragraph — repo.go implements the repository pattern for the
// Paragraph model.
package paragraph

import (
        "context"
        "errors"

        "github.com/writwhit/backend/main/database"
        "github.com/writwhit/backend/main/utils"
        "gorm.io/gorm"
)

// Repository is the persistence contract for the Paragraph aggregate.
type Repository interface {
        // Create inserts a new paragraph.
        Create(ctx context.Context, p *Paragraph) error
        // CreateBatch inserts multiple paragraphs in a single transaction.
        CreateBatch(ctx context.Context, ps []*Paragraph) error
        // FindByID loads a paragraph by primary key.
        FindByID(ctx context.Context, id string) (*Paragraph, error)
        // FindByChapterID returns paragraphs belonging to chapterID, ordered
        // by `order` asc then created_at asc.
        FindByChapterID(ctx context.Context, chapterID string, page, pageSize int) ([]Paragraph, int64, error)
        // Update persists changes to an already-loaded paragraph.
        Update(ctx context.Context, p *Paragraph) error
        // Delete soft-deletes a paragraph by id.
        Delete(ctx context.Context, id string) error
        // Reorder applies a batch of order updates to paragraphs in chapterID.
        Reorder(ctx context.Context, chapterID string, orders map[string]int) error
        // UpdateWordCount sets the word_count column.
        UpdateWordCount(ctx context.Context, id string, words int) error
        // IncrementCommentCount atomically adjusts the comment_count column by delta.
        IncrementCommentCount(ctx context.Context, id string, delta int) error
        // CountByChapterID returns the paragraph count for chapterID.
        CountByChapterID(ctx context.Context, chapterID string) (int64, error)
        // SumWordCountByChapter returns the total word_count (character count)
        // across all non-deleted paragraphs in chapterID. Used by the wiring layer
        // to recompute chapter_statistics.word_count after any paragraph mutation.
        SumWordCountByChapter(ctx context.Context, chapterID string) (int64, error)
        // SumWordCountByBook returns the total word_count across all non-deleted
        // paragraphs belonging to any chapter of bookID. Used by the wiring layer
        // to recompute book_statistics.word_count. The JOIN to chapters is raw
        // SQL because GORM's soft-delete auto-filter does not cross tables.
        SumWordCountByBook(ctx context.Context, bookID string) (int64, error)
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

// Create inserts p.
func (r *gormRepository) Create(ctx context.Context, p *Paragraph) error {
        return r.db.WithContext(ctx).Create(p).Error
}

// CreateBatch inserts ps in a single transaction. Either all succeed or none do; partial inserts are rolled back.
func (r *gormRepository) CreateBatch(ctx context.Context, ps []*Paragraph) error {
        if len(ps) == 0 {
                return nil
        }
        return r.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
                for _, p := range ps {
                        if err := tx.Create(p).Error; err != nil {
                                return err
                        }
                }
                return nil
        })
}

// FindByID loads a paragraph by id.
func (r *gormRepository) FindByID(ctx context.Context, id string) (*Paragraph, error) {
        var p Paragraph
        if err := r.db.WithContext(ctx).First(&p, "id = ?", id).Error; err != nil {
                if errors.Is(err, gorm.ErrRecordNotFound) {
                        return nil, utils.ErrNotFound
                }
                return nil, err
        }
        return &p, nil
}

// FindByChapterID returns paragraphs in chapterID, paginated.
func (r *gormRepository) FindByChapterID(ctx context.Context, chapterID string, page, pageSize int) ([]Paragraph, int64, error) {
        page, pageSize = clampPaging(page, pageSize)
        var paragraphs []Paragraph
        var total int64
        db := r.db.WithContext(ctx).Model(&Paragraph{}).Where("chapter_id = ?", chapterID)
        if err := db.Count(&total).Error; err != nil {
                return nil, 0, err
        }
        offset := (page - 1) * pageSize
        if err := db.Order("\"order\" ASC, created_at ASC").Offset(offset).Limit(pageSize).Find(&paragraphs).Error; err != nil {
                return nil, 0, err
        }
        return paragraphs, total, nil
}

// Update persists p.
func (r *gormRepository) Update(ctx context.Context, p *Paragraph) error {
        return r.db.WithContext(ctx).Save(p).Error
}

// Delete soft-deletes by id.
func (r *gormRepository) Delete(ctx context.Context, id string) error {
        if err := r.db.WithContext(ctx).Delete(&Paragraph{}, "id = ?", id).Error; err != nil {
                if errors.Is(err, gorm.ErrRecordNotFound) {
                        return utils.ErrNotFound
                }
                return err
        }
        return nil
}

// Reorder applies a batch of order updates in a single transaction.
func (r *gormRepository) Reorder(ctx context.Context, chapterID string, orders map[string]int) error {
        return r.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
                for pID, newOrder := range orders {
                        if err := tx.Model(&Paragraph{}).
                                Where("id = ? AND chapter_id = ?", pID, chapterID).
                                UpdateColumn("\"order\"", newOrder).Error; err != nil {
                                return err
                        }
                }
                return nil
        })
}

// UpdateWordCount sets the word_count column.
func (r *gormRepository) UpdateWordCount(ctx context.Context, id string, words int) error {
        return r.db.WithContext(ctx).Model(&Paragraph{}).Where("id = ?", id).
                UpdateColumn("word_count", words).Error
}

// IncrementCommentCount atomically adjusts the comment_count column by delta.
func (r *gormRepository) IncrementCommentCount(ctx context.Context, id string, delta int) error {
        return r.db.WithContext(ctx).Model(&Paragraph{}).Where("id = ?", id).
                UpdateColumn("comment_count", gorm.Expr("GREATEST(comment_count + ?, 0)", delta)).Error
}

// CountByChapterID returns the paragraph count for chapterID.
func (r *gormRepository) CountByChapterID(ctx context.Context, chapterID string) (int64, error) {
        var n int64
        if err := r.db.WithContext(ctx).Model(&Paragraph{}).Where("chapter_id = ?", chapterID).Count(&n).Error; err != nil {
                return 0, err
        }
        return n, nil
}

// SumWordCountByChapter returns the total word_count across all non-deleted paragraphs in chapterID.
func (r *gormRepository) SumWordCountByChapter(ctx context.Context, chapterID string) (int64, error) {
        var sum int64
        if err := r.db.WithContext(ctx).Model(&Paragraph{}).
                Where("chapter_id = ?", chapterID).
                Select("COALESCE(SUM(word_count), 0)").
                Scan(&sum).Error; err != nil {
                return 0, err
        }
        return sum, nil
}

// SumWordCountByBook returns the total word_count across all non-deleted paragraphs belonging to any chapter of bookID.
func (r *gormRepository) SumWordCountByBook(ctx context.Context, bookID string) (int64, error) {
        var sum int64
        if err := r.db.WithContext(ctx).Raw(`
                SELECT COALESCE(SUM(p.word_count), 0)
                FROM paragraphs p
                JOIN chapters c ON p.chapter_id = c.id
                WHERE c.book_id = ? AND p.deleted_at IS NULL AND c.deleted_at IS NULL
        `, bookID).Scan(&sum).Error; err != nil {
                return 0, err
        }
        return sum, nil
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