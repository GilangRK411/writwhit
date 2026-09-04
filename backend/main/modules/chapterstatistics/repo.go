// Package chapterstatistics — repo.go implements the repository pattern. The
// Repository interface decouples the aggregator + chapter service + upvote /
// comment adjusters from gorm; gormRepository is the production
// implementation. All counter mutations are atomic (PostgreSQL row-level lock
// via UPDATE ... SET col = col + ?) to support concurrent event dispatch.
package chapterstatistics

import (
        "context"
        "errors"
        "time"

        "github.com/writwhit/backend/main/database"
        "github.com/writwhit/backend/main/utils"
        "gorm.io/gorm"
)

// Repository is the persistence contract for the chapter_statistics table.
// All methods accept a context so callers can propagate cancellation.
type Repository interface {
        // Get returns the statistics row for chapterID. Returns utils.ErrNotFound
        // when the row does not exist (chapter has no engagement yet). Callers
        // that need a zero-value row for missing chapters should use GetOrCreate.
        Get(ctx context.Context, chapterID string) (*ChapterStatistics, error)
        // GetByChapterIDs returns a map of chapterID → statistics for batch
        // lookups. Missing rows are absent from the map (callers should treat
        // absence as zero). Used by chapter.Service to avoid N+1 on listing
        // endpoints.
        GetByChapterIDs(ctx context.Context, chapterIDs []string) (map[string]*ChapterStatistics, error)
        // GetOrCreate returns the existing row, or inserts a fresh zero-value
        // row keyed by chapterID when one does not exist. Used by the adjusters
        // for the first upvote / comment on a chapter + by chapter.Service for
        // ToDTO when the chapter is freshly created.
        GetOrCreate(ctx context.Context, chapterID string) (*ChapterStatistics, error)
        // EnsureRow inserts a zero-value row for chapterID if one does not exist.
        // Idempotent — no-op when the row already exists. Returns the row.
        EnsureRow(ctx context.Context, chapterID string) (*ChapterStatistics, error)
        // Update persists changes to an already-loaded row (full-record save).
        Update(ctx context.Context, s *ChapterStatistics) error
        // Delete removes the row for chapterID. Idempotent (no error on missing).
        Delete(ctx context.Context, chapterID string) error
        // UpdateWordCount sets the word_count column to words (overwrite, not
        // increment — chapter word counts are recomputed from the paragraphs and
        // rewritten, not adjusted by delta). Mirrors bookstatistics.UpdateWordCount.
        UpdateWordCount(ctx context.Context, chapterID string, words int64) error
        // IncrementUpvoteCount atomically adjusts upvote_count by delta. Clamped
        // at 0 via GREATEST to prevent negative counts on race conditions.
        IncrementUpvoteCount(ctx context.Context, chapterID string, delta int64) error
        // IncrementCommentCount atomically adjusts comment_count by delta.
        IncrementCommentCount(ctx context.Context, chapterID string, delta int64) error
        // IncrementUniqueReader atomically increments unique_reader_count by 1.
        IncrementUniqueReader(ctx context.Context, chapterID string) error
        // IncrementTotalChapterReads atomically adjusts total_chapter_reads by
        // delta (Phase 2 — delta is typically +1 per chapter.read event).
        IncrementTotalChapterReads(ctx context.Context, chapterID string, delta int64) error
        // TouchLastActivity sets last_activity_at to now (or ts when non-zero).
        // Called by the aggregator on every engagement event.
        TouchLastActivity(ctx context.Context, chapterID string, ts time.Time) error
}

// gormRepository is the production Repository backed by gorm.
type gormRepository struct {
        db *gorm.DB
}

// NewRepository builds a gormRepository. db may be nil, in which case the
// package-level singleton database.GetDB() is used.
func NewRepository(db *gorm.DB) Repository {
        if db == nil {
                db = database.GetDB()
        }
        return &gormRepository{db: db}
}

// Get returns the statistics row for chapterID.
func (r *gormRepository) Get(ctx context.Context, chapterID string) (*ChapterStatistics, error) {
        var s ChapterStatistics
        if err := r.db.WithContext(ctx).First(&s, "chapter_id = ?", chapterID).Error; err != nil {
                if errors.Is(err, gorm.ErrRecordNotFound) {
                        return nil, utils.ErrNotFound
                }
                return nil, err
        }
        return &s, nil
}

// GetByChapterIDs returns a map of chapterID → statistics for batch lookups.
// Missing rows are absent from the map. Returns an empty map (not nil) when
// chapterIDs is empty.
func (r *gormRepository) GetByChapterIDs(ctx context.Context, chapterIDs []string) (map[string]*ChapterStatistics, error) {
        out := make(map[string]*ChapterStatistics, len(chapterIDs))
        if len(chapterIDs) == 0 {
                return out, nil
        }
        var rows []ChapterStatistics
        if err := r.db.WithContext(ctx).Where("chapter_id IN ?", chapterIDs).Find(&rows).Error; err != nil {
                return nil, err
        }
        for i := range rows {
                row := rows[i]
                out[row.ChapterID] = &row
        }
        return out, nil
}

// GetOrCreate returns the existing row or inserts a fresh zero-value row.
func (r *gormRepository) GetOrCreate(ctx context.Context, chapterID string) (*ChapterStatistics, error) {
        if existing, err := r.Get(ctx, chapterID); err == nil {
                return existing, nil
        } else if !errors.Is(err, utils.ErrNotFound) {
                return nil, err
        }
        return r.EnsureRow(ctx, chapterID)
}

// EnsureRow inserts a zero-value row if none exists. Idempotent.
func (r *gormRepository) EnsureRow(ctx context.Context, chapterID string) (*ChapterStatistics, error) {
        s := &ChapterStatistics{ChapterID: chapterID}
        if err := r.db.WithContext(ctx).
                Where("chapter_id = ?", chapterID).
                FirstOrCreate(s, &ChapterStatistics{ChapterID: chapterID}).Error; err != nil {
                return nil, err
        }
        return s, nil
}

// Update persists s (full-record save).
func (r *gormRepository) Update(ctx context.Context, s *ChapterStatistics) error {
        return r.db.WithContext(ctx).Save(s).Error
}

// Delete removes the row for chapterID.
func (r *gormRepository) Delete(ctx context.Context, chapterID string) error {
        return r.db.WithContext(ctx).Where("chapter_id = ?", chapterID).Delete(&ChapterStatistics{}).Error
}

// UpdateWordCount sets the word_count column (overwrite).
func (r *gormRepository) UpdateWordCount(ctx context.Context, chapterID string, words int64) error {
        return r.db.WithContext(ctx).Model(&ChapterStatistics{}).Where("chapter_id = ?", chapterID).
                UpdateColumn("word_count", words).Error
}

// IncrementUpvoteCount atomically adjusts upvote_count. Clamped at 0 via
// GREATEST to prevent negative counts.
func (r *gormRepository) IncrementUpvoteCount(ctx context.Context, chapterID string, delta int64) error {
        return r.db.WithContext(ctx).Model(&ChapterStatistics{}).Where("chapter_id = ?", chapterID).
                UpdateColumn("upvote_count", gorm.Expr("GREATEST(upvote_count + ?, 0)", delta)).Error
}

// IncrementCommentCount atomically adjusts comment_count.
func (r *gormRepository) IncrementCommentCount(ctx context.Context, chapterID string, delta int64) error {
        return r.db.WithContext(ctx).Model(&ChapterStatistics{}).Where("chapter_id = ?", chapterID).
                UpdateColumn("comment_count", gorm.Expr("GREATEST(comment_count + ?, 0)", delta)).Error
}

// IncrementUniqueReader atomically increments unique_reader_count by 1.
func (r *gormRepository) IncrementUniqueReader(ctx context.Context, chapterID string) error {
        return r.db.WithContext(ctx).Model(&ChapterStatistics{}).Where("chapter_id = ?", chapterID).
                UpdateColumn("unique_reader_count", gorm.Expr("unique_reader_count + 1")).Error
}

// IncrementTotalChapterReads atomically adjusts total_chapter_reads.
func (r *gormRepository) IncrementTotalChapterReads(ctx context.Context, chapterID string, delta int64) error {
        return r.db.WithContext(ctx).Model(&ChapterStatistics{}).Where("chapter_id = ?", chapterID).
                UpdateColumn("total_chapter_reads", gorm.Expr("GREATEST(total_chapter_reads + ?, 0)", delta)).Error
}

// TouchLastActivity sets last_activity_at to ts (or now when ts is zero).
func (r *gormRepository) TouchLastActivity(ctx context.Context, chapterID string, ts time.Time) error {
        if ts.IsZero() {
                ts = time.Now().UTC()
        }
        return r.db.WithContext(ctx).Model(&ChapterStatistics{}).Where("chapter_id = ?", chapterID).
                UpdateColumn("last_activity_at", ts).Error
}
