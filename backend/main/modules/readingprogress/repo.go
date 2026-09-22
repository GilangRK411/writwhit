// Package readingprogress — repo.go implements the repository pattern for
// the chapter_reading_progress table. The Repository interface decouples the
// readingprogress.Service + chapter.Service from gorm; gormRepository is the
// production implementation.
//
// Phase 2 responsibilities:
//
//  1. Get existing progress row for (userID, chapterID).
//  2. Upsert progress with MONOTONIC semantics: progress = GREATEST(existing, new).
//     This prevents the "progress mundur" bug where re-opening a chapter (which
//     passively fires UpdateProgress(progress=0)) would overwrite a previously
//     saved higher progress. With GREATEST, opening a chapter never decreases
//     stored progress.
//  3. Detect "isFirst" (new row INSERT-ed vs UPDATE) so the service can
//     increment unique_reader_count exactly once per (user, chapter) pair.
//  4. Detect "isJustCompleted" (completed_at flipped NULL → set on this
//     upsert) so the service can dispatch chapter.completed exactly once.
package readingprogress

import (
	"context"
	"errors"
	"time"

	"github.com/writwhit/backend/main/database"
	"github.com/writwhit/backend/main/utils"
	"gorm.io/gorm"
)

// Repository is the persistence contract for chapter_reading_progress.
type Repository interface {
	// Get returns the progress row for (userID, chapterID). Returns
	// utils.ErrNotFound when no row exists (first read by this user).
	Get(ctx context.Context, userID, chapterID string) (*ReadingProgress, error)

	// Upsert inserts or updates the progress row with MONOTONIC semantics:
	// progress is set to GREATEST(existing, new) so re-opening a chapter
	// never decreases stored progress.
	Upsert(ctx context.Context, userID, chapterID, bookID string, progress int, now time.Time) (row *ReadingProgress, isFirst bool, isJustCompleted bool, err error)

	// CountDistinctUsersByBook returns the count of unique users who have
	// at least one chapter_reading_progress row for the given book. Used by
	// admin / recompute endpoints to verify book_statistics.unique_reader_count
	// is in sync with the source-of-truth table.
	CountDistinctUsersByBook(ctx context.Context, bookID string) (int64, error)

	// ListByUserAndBook returns every chapter the user has progress for
	// in the given book. Used by the "continue reading" UI on the frontend.
	ListByUserAndBook(ctx context.Context, userID, bookID string) ([]*ReadingProgress, error)

	// ListByUser returns every progress row for a user (across all books).
	// Used by wrapDeleteAccount's cleanup hook.
	ListByUser(ctx context.Context, userID string) ([]*ReadingProgress, error)

	// ListContinueReading returns the "continue reading" list for a user.
	ListContinueReading(ctx context.Context, userID string, limit int) ([]*ContinueReadingEntry, error)

	// DeleteAllForUser cascades on account deletion. Called by the wiring
	// layer's wrapDeleteAccount (best-effort — failures logged, not fatal).
	DeleteAllForUser(ctx context.Context, userID string) error
}

// gormRepository is the production Repository backed by gorm.
type gormRepository struct {
	db *gorm.DB
}

// NewRepository builds a gormRepository. db may be nil, in which case the
// package-level singleton database.GetDB() is used (so callers can construct
// the repo before database.Connect has run, e.g. in tests).
func NewRepository(db *gorm.DB) Repository {
	if db == nil {
		db = database.GetDB()
	}
	return &gormRepository{db: db}
}

// Get returns the progress row for (userID, chapterID).
func (r *gormRepository) Get(ctx context.Context, userID, chapterID string) (*ReadingProgress, error) {
	var rp ReadingProgress
	if err := r.db.WithContext(ctx).
		Where("user_id = ? AND chapter_id = ?", userID, chapterID).
		First(&rp).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, utils.ErrNotFound
		}
		return nil, err
	}
	return &rp, nil
}

// UpsertResult is the row returned by the upsert's RETURNING clause.
type UpsertResult struct {
	UserID          string     `gorm:"column:user_id"`
	ChapterID       string     `gorm:"column:chapter_id"`
	BookID          string     `gorm:"column:book_id"`
	Progress        int        `gorm:"column:progress"`
	ReadAt          time.Time  `gorm:"column:read_at"`
	CompletedAt     *time.Time `gorm:"column:completed_at"`
	IsInsert        bool       `gorm:"column:is_insert"`
	IsJustCompleted bool       `gorm:"column:is_just_completed"`
}

// Upsert implements the monotonic-progress upsert via PostgreSQL's
// INSERT ... ON CONFLICT ... DO UPDATE ... RETURNING clause.
func (r *gormRepository) Upsert(ctx context.Context, userID, chapterID, bookID string, progress int, now time.Time) (*ReadingProgress, bool, bool, error) {
	if progress < 0 {
		progress = 0
	}
	if progress > 100 {
		progress = 100
	}
	if now.IsZero() {
		now = time.Now().UTC()
	}

	var completedAtOnInsert interface{}
	if progress >= 100 {
		completedAtOnInsert = now
	}

	const query = `
INSERT INTO chapter_reading_progress
    (user_id, chapter_id, book_id, progress, read_at, completed_at, created_at, updated_at)
VALUES
    (?, ?, ?, ?, ?, ?, ?, ?)
ON CONFLICT (user_id, chapter_id) DO UPDATE
SET
    progress = GREATEST(chapter_reading_progress.progress, EXCLUDED.progress),
    book_id  = COALESCE(chapter_reading_progress.book_id, EXCLUDED.book_id),
    read_at  = EXCLUDED.read_at,
    completed_at = CASE
        WHEN chapter_reading_progress.completed_at IS NULL
             AND EXCLUDED.progress >= 100
        THEN EXCLUDED.read_at
        ELSE chapter_reading_progress.completed_at
    END,
    updated_at = NOW()
RETURNING
    user_id,
    chapter_id,
    book_id,
    progress,
    read_at,
    completed_at,
    (xmax = 0) AS is_insert,
    (completed_at IS NOT NULL AND completed_at = read_at) AS is_just_completed
`

	var res UpsertResult
	if err := r.db.WithContext(ctx).Raw(query,
		userID,
		chapterID,
		bookID,
		progress,
		now,
		completedAtOnInsert,
		now,
		now,
	).Scan(&res).Error; err != nil {
		return nil, false, false, err
	}

	if res.UserID == "" {
		return nil, false, false, utils.New(500, "readingprogress: upsert returned no row")
	}

	row := &ReadingProgress{
		UserID:      res.UserID,
		ChapterID:   res.ChapterID,
		BookID:      res.BookID,
		Progress:    res.Progress,
		ReadAt:      res.ReadAt,
		CompletedAt: res.CompletedAt,
	}
	return row, res.IsInsert, res.IsJustCompleted, nil
}

// CountDistinctUsersByBook returns the count of unique users with at least
// one reading_progress row for the book.
func (r *gormRepository) CountDistinctUsersByBook(ctx context.Context, bookID string) (int64, error) {
	var n int64
	if err := r.db.WithContext(ctx).Model(&ReadingProgress{}).
		Where("book_id = ?", bookID).
		Distinct("user_id").
		Count(&n).Error; err != nil {
		return 0, err
	}
	return n, nil
}

// ListByUserAndBook returns every progress row for (userID, bookID), ordered
// by read_at descending (most-recent first).
func (r *gormRepository) ListByUserAndBook(ctx context.Context, userID, bookID string) ([]*ReadingProgress, error) {
	var rows []*ReadingProgress
	if err := r.db.WithContext(ctx).
		Where("user_id = ? AND book_id = ?", userID, bookID).
		Order("read_at DESC").
		Find(&rows).Error; err != nil {
		return nil, err
	}
	return rows, nil
}

// ListByUser returns every progress row for a user.
func (r *gormRepository) ListByUser(ctx context.Context, userID string) ([]*ReadingProgress, error) {
	var rows []*ReadingProgress
	if err := r.db.WithContext(ctx).
		Where("user_id = ?", userID).
		Find(&rows).Error; err != nil {
		return nil, err
	}
	return rows, nil
}

// ListContinueReading returns the "continue reading" list: one entry per
// book, the most recent chapter being read in that book.
func (r *gormRepository) ListContinueReading(ctx context.Context, userID string, limit int) ([]*ContinueReadingEntry, error) {
	if limit <= 0 || limit > 50 {
		limit = 10
	}

	const query = `
SELECT * FROM (
    SELECT DISTINCT ON (rp.book_id)
        rp.book_id,
        rp.chapter_id,
        rp.progress,
        (rp.progress >= 100) AS completed,
        rp.read_at,
        rp.completed_at,
        b.title         AS book_title,
        b.cover_url     AS book_cover_url,
        c.title         AS chapter_title,
        c."order"       AS chapter_order
    FROM chapter_reading_progress rp
    JOIN books b    ON b.id = rp.book_id
    JOIN chapters c ON c.id = rp.chapter_id
    WHERE rp.user_id = ?
      AND b.deleted_at IS NULL
    ORDER BY rp.book_id, rp.read_at DESC
) AS latest_per_book
ORDER BY read_at DESC
LIMIT ?
`
	var rows []*ContinueReadingEntry
	if err := r.db.WithContext(ctx).Raw(query, userID, limit).Scan(&rows).Error; err != nil {
		return nil, err
	}
	return rows, nil
}

// DeleteAllForUser cascades on account deletion.
func (r *gormRepository) DeleteAllForUser(ctx context.Context, userID string) error {
	return r.db.WithContext(ctx).
		Where("user_id = ?", userID).
		Delete(&ReadingProgress{}).Error
}
