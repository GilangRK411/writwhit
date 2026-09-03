// Package bookstatistics — repo.go implements the repository pattern. The
// Repository interface decouples the aggregator + book service from gorm;
// gormRepository is the production implementation. All counter mutations
// are atomic (PostgreSQL row-level lock via UPDATE ... SET col = col + ?)
// to support concurrent event dispatch.
package bookstatistics

import (
        "context"
        "errors"
        "time"

        "github.com/writwhit/backend/main/database"
        "github.com/writwhit/backend/main/utils"
        "gorm.io/gorm"
)

// Repository is the persistence contract for the book_statistics table.
// All methods accept a context so callers can propagate cancellation.
type Repository interface {
        // Get returns the statistics row for bookID. Returns utils.ErrNotFound
        // when the row does not exist (book has no engagement yet). Callers
        // that need a zero-value row for missing books should use GetOrCreate.
        Get(ctx context.Context, bookID string) (*BookStatistics, error)
        // GetByBookIDs returns a map of bookID → statistics for batch lookups.
        // Missing rows are absent from the map (callers should treat absence
        // as zero). Used by book.Service.toDTOBatch to avoid N+1 on listing
        // endpoints.
        GetByBookIDs(ctx context.Context, bookIDs []string) (map[string]*BookStatistics, error)
        // GetOrCreate returns the existing row, or inserts a fresh zero-value
        // row keyed by bookID when one does not exist. Used by the aggregator
        // for the first event on a book + by book.Service for ToDTO when the
        // book is freshly created.
        GetOrCreate(ctx context.Context, bookID string) (*BookStatistics, error)
        // EnsureRow inserts a zero-value row for bookID if one does not exist.
        // Idempotent — no-op when the row already exists. Returns the row.
        EnsureRow(ctx context.Context, bookID string) (*BookStatistics, error)
        // Update persists changes to an already-loaded row (full-record save).
        // Prefer the Increment* / Adjust* / Set* methods for atomic counter
        // updates — Update is exposed for the rare case where a caller needs
        // to mutate multiple non-counter fields at once (e.g. setting
        // LastActivityAt + a counter in one transaction).
        Update(ctx context.Context, s *BookStatistics) error
        // Delete removes the row for bookID. Idempotent (no error on missing).
        // Called by the aggregator on BookDeleted.
        Delete(ctx context.Context, bookID string) error
        // IncrementLikeCount atomically adjusts like_count by delta. Clamped at
        // 0 via GREATEST to prevent negative counts on race conditions.
        IncrementLikeCount(ctx context.Context, bookID string, delta int64) error
        // IncrementCommentCount atomically adjusts comment_count by delta.
        IncrementCommentCount(ctx context.Context, bookID string, delta int64) error
        // IncrementChapterCount atomically adjusts chapter_count by delta.
        IncrementChapterCount(ctx context.Context, bookID string, delta int64) error
        // UpdateWordCount sets the word_count column to words (overwrite, not
        // increment — chapter word counts are recomputed from the paragraphs
        // and rewritten, not adjusted by delta).
        UpdateWordCount(ctx context.Context, bookID string, words int64) error
        // IncrementBookmarkCount atomically adjusts bookmark_count by delta.
        IncrementBookmarkCount(ctx context.Context, bookID string, delta int64) error
        // IncrementChapterUpvoteCount atomically adjusts chapter_upvote_count.
        IncrementChapterUpvoteCount(ctx context.Context, bookID string, delta int64) error
        // IncrementChapterCommentCount atomically adjusts chapter_comment_count.
        IncrementChapterCommentCount(ctx context.Context, bookID string, delta int64) error
        // IncrementUniqueReader atomically adjusts unique_reader_count by 1
        // (Phase 2 — only call when a (book, user) pair is seen for the first
        // time).
        IncrementUniqueReader(ctx context.Context, bookID string) error
        // IncrementTotalChapterReads atomically adjusts total_chapter_reads by
        // delta (Phase 2 — delta is typically +1 per chapter.read event).
        IncrementTotalChapterReads(ctx context.Context, bookID string, delta int64) error
        // AdjustRating atomically adjusts rating_count + rating_sum in a
        // single UPDATE statement. Both columns are clamped at 0 via
        // GREATEST to prevent negative counts on edge cases.
        AdjustRating(ctx context.Context, bookID string, countDelta, sumDelta int64) error
        // SetFollowerCount overwrites follower_count (Phase 2 — currently no
        // endpoint increments it; this is provided for future book-follow /
        // author-follow wiring that may set it from a COUNT(*) query).
        SetFollowerCount(ctx context.Context, bookID string, count int64) error
        // TouchLastActivity sets last_activity_at to now (or ts when non-zero).
        // Called by the aggregator on every engagement event so the Phase 3
        // scorer can use recency weighting.
        TouchLastActivity(ctx context.Context, bookID string, ts time.Time) error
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

// Get returns the statistics row for bookID.
func (r *gormRepository) Get(ctx context.Context, bookID string) (*BookStatistics, error) {
        var s BookStatistics
        if err := r.db.WithContext(ctx).First(&s, "book_id = ?", bookID).Error; err != nil {
                if errors.Is(err, gorm.ErrRecordNotFound) {
                        return nil, utils.ErrNotFound
                }
                return nil, err
        }
        return &s, nil
}

// GetByBookIDs returns a map of bookID → statistics for batch lookups.
// Missing rows are absent from the map. Returns an empty map (not nil)
// when bookIDs is empty.
func (r *gormRepository) GetByBookIDs(ctx context.Context, bookIDs []string) (map[string]*BookStatistics, error) {
        out := make(map[string]*BookStatistics, len(bookIDs))
        if len(bookIDs) == 0 {
                return out, nil
        }
        var rows []BookStatistics
        if err := r.db.WithContext(ctx).Where("book_id IN ?", bookIDs).Find(&rows).Error; err != nil {
                return nil, err
        }
        for i := range rows {
                row := rows[i] // capture for pointer
                out[row.BookID] = &row
        }
        return out, nil
}

// GetOrCreate returns the existing row or inserts a fresh zero-value row.
func (r *gormRepository) GetOrCreate(ctx context.Context, bookID string) (*BookStatistics, error) {
        if existing, err := r.Get(ctx, bookID); err == nil {
                return existing, nil
        } else if !errors.Is(err, utils.ErrNotFound) {
                return nil, err
        }
        return r.EnsureRow(ctx, bookID)
}

// EnsureRow inserts a zero-value row if none exists. Idempotent.
func (r *gormRepository) EnsureRow(ctx context.Context, bookID string) (*BookStatistics, error) {
        s := &BookStatistics{BookID: bookID}
        // ON CONFLICT (book_id) DO NOTHING — idempotent insert. We then SELECT
        // to return the row (whether it pre-existed or was just inserted).
        if err := r.db.WithContext(ctx).
                Where("book_id = ?", bookID).
                FirstOrCreate(s, &BookStatistics{BookID: bookID}).Error; err != nil {
                return nil, err
        }
        return s, nil
}

// Update persists s (full-record save).
func (r *gormRepository) Update(ctx context.Context, s *BookStatistics) error {
        return r.db.WithContext(ctx).Save(s).Error
}

// Delete removes the row for bookID.
func (r *gormRepository) Delete(ctx context.Context, bookID string) error {
        return r.db.WithContext(ctx).Where("book_id = ?", bookID).Delete(&BookStatistics{}).Error
}

// IncrementLikeCount atomically adjusts like_count.
func (r *gormRepository) IncrementLikeCount(ctx context.Context, bookID string, delta int64) error {
        return r.db.WithContext(ctx).Model(&BookStatistics{}).Where("book_id = ?", bookID).
                UpdateColumn("like_count", gorm.Expr("GREATEST(like_count + ?, 0)", delta)).Error
}

// IncrementCommentCount atomically adjusts comment_count.
func (r *gormRepository) IncrementCommentCount(ctx context.Context, bookID string, delta int64) error {
        return r.db.WithContext(ctx).Model(&BookStatistics{}).Where("book_id = ?", bookID).
                UpdateColumn("comment_count", gorm.Expr("GREATEST(comment_count + ?, 0)", delta)).Error
}

// IncrementChapterCount atomically adjusts chapter_count.
func (r *gormRepository) IncrementChapterCount(ctx context.Context, bookID string, delta int64) error {
        return r.db.WithContext(ctx).Model(&BookStatistics{}).Where("book_id = ?", bookID).
                UpdateColumn("chapter_count", gorm.Expr("GREATEST(chapter_count + ?, 0)", delta)).Error
}

// UpdateWordCount sets the word_count column.
func (r *gormRepository) UpdateWordCount(ctx context.Context, bookID string, words int64) error {
        return r.db.WithContext(ctx).Model(&BookStatistics{}).Where("book_id = ?", bookID).
                UpdateColumn("word_count", words).Error
}

// IncrementBookmarkCount atomically adjusts bookmark_count.
func (r *gormRepository) IncrementBookmarkCount(ctx context.Context, bookID string, delta int64) error {
        return r.db.WithContext(ctx).Model(&BookStatistics{}).Where("book_id = ?", bookID).
                UpdateColumn("bookmark_count", gorm.Expr("GREATEST(bookmark_count + ?, 0)", delta)).Error
}

// IncrementChapterUpvoteCount atomically adjusts chapter_upvote_count.
func (r *gormRepository) IncrementChapterUpvoteCount(ctx context.Context, bookID string, delta int64) error {
        return r.db.WithContext(ctx).Model(&BookStatistics{}).Where("book_id = ?", bookID).
                UpdateColumn("chapter_upvote_count", gorm.Expr("GREATEST(chapter_upvote_count + ?, 0)", delta)).Error
}

// IncrementChapterCommentCount atomically adjusts chapter_comment_count.
func (r *gormRepository) IncrementChapterCommentCount(ctx context.Context, bookID string, delta int64) error {
        return r.db.WithContext(ctx).Model(&BookStatistics{}).Where("book_id = ?", bookID).
                UpdateColumn("chapter_comment_count", gorm.Expr("GREATEST(chapter_comment_count + ?, 0)", delta)).Error
}

// IncrementUniqueReader atomically increments unique_reader_count by 1.
func (r *gormRepository) IncrementUniqueReader(ctx context.Context, bookID string) error {
        return r.db.WithContext(ctx).Model(&BookStatistics{}).Where("book_id = ?", bookID).
                UpdateColumn("unique_reader_count", gorm.Expr("unique_reader_count + 1")).Error
}

// IncrementTotalChapterReads atomically adjusts total_chapter_reads.
func (r *gormRepository) IncrementTotalChapterReads(ctx context.Context, bookID string, delta int64) error {
        return r.db.WithContext(ctx).Model(&BookStatistics{}).Where("book_id = ?", bookID).
                UpdateColumn("total_chapter_reads", gorm.Expr("GREATEST(total_chapter_reads + ?, 0)", delta)).Error
}

// AdjustRating atomically adjusts rating_count + rating_sum.
func (r *gormRepository) AdjustRating(ctx context.Context, bookID string, countDelta, sumDelta int64) error {
        return r.db.WithContext(ctx).Model(&BookStatistics{}).Where("book_id = ?", bookID).
                Updates(map[string]interface{}{
                        "rating_count": gorm.Expr("GREATEST(rating_count + ?, 0)", countDelta),
                        "rating_sum":   gorm.Expr("GREATEST(rating_sum + ?, 0)", sumDelta),
                }).Error
}

// SetFollowerCount overwrites follower_count.
func (r *gormRepository) SetFollowerCount(ctx context.Context, bookID string, count int64) error {
        return r.db.WithContext(ctx).Model(&BookStatistics{}).Where("book_id = ?", bookID).
                UpdateColumn("follower_count", count).Error
}

// TouchLastActivity sets last_activity_at to ts (or now when ts is zero).
func (r *gormRepository) TouchLastActivity(ctx context.Context, bookID string, ts time.Time) error {
        if ts.IsZero() {
                ts = time.Now().UTC()
        }
        return r.db.WithContext(ctx).Model(&BookStatistics{}).Where("book_id = ?", bookID).
                UpdateColumn("last_activity_at", ts).Error
}
