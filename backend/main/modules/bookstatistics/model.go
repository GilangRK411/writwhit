// Package bookstatistics — model.go defines the GORM model for the
// book_statistics table, the denormalised counters that drive the popular-
// score scorer (Phase 3) AND the BookResponse wire fields.
//
// Design rationale — why a separate table (vs columns on books):
//   1. Separation of concerns: books holds editorial data (title,
//      description, cover, authorship), book_statistics holds derived
//      engagement state. They change at different rates and for different
//      reasons.
//   2. Write amplification: every like/follow/rating/event bumps a counter.
//      Keeping these on a separate row avoids rewriting the (larger) books
//      row + invalidating its indexes on every engagement.
//   3. Future scorer-friendly: the Phase 3 scorer will scan book_statistics
//      for snapshot recompute. A dedicated table keeps that scan tight
//      (no JOIN to books, no filter on editorial columns).
//   4. Schema evolution: new counters (e.g. read_through_count in Phase 2)
//      can be added here without touching the books migration.
//
// Lifecycle: the row is created lazily by the event aggregator when the
// first event for a book arrives (or eagerly by book.Service.Create via the
// event publisher's BookPublished event). It is deleted when the book is
// hard-deleted (the BookDeleted event triggers aggregator cleanup).
//
// The model self-registers with the database package via init() so the
// AutoMigrate in database.Connect picks it up.
package bookstatistics

import (
	"time"

	"github.com/google/uuid"
	"github.com/writwhit/backend/main/database"
	"gorm.io/gorm"
)

// BookStatistics is the denormalised counter row for a single book. There
// is a 1:1 relationship with books (the BookID is the primary key — same as
// the books.id). We use BookID (not a separate surrogate id) so the
// aggregator can upsert with a single ON CONFLICT clause.
type BookStatistics struct {
	BookID string `gorm:"primaryKey;type:text" json:"book_id"`
	ChapterCount  int64 `gorm:"default:0" json:"chapter_count"`
	WordCount     int64 `gorm:"default:0" json:"word_count"`
	FollowerCount int64 `gorm:"default:0" json:"follower_count"`
	LikeCount     int64 `gorm:"default:0" json:"like_count"`
	RatingCount   int64 `gorm:"default:0" json:"rating_count"`
	RatingSum    int64 `gorm:"default:0" json:"rating_sum"`
	CommentCount int64 `gorm:"default:0" json:"comment_count"`
	BookmarkCount int64 `gorm:"default:0" json:"bookmark_count"`
	UniqueReaderCount int64 `gorm:"default:0" json:"unique_reader_count"`
	TotalChapterReads int64 `gorm:"default:0" json:"total_chapter_reads"`
	ChapterUpvoteCount int64 `gorm:"default:0" json:"chapter_upvote_count"`
	ChapterCommentCount int64 `gorm:"default:0" json:"chapter_comment_count"`
	LastActivityAt time.Time `gorm:"index" json:"last_activity_at"`
	CreatedAt time.Time `json:"created_at"`
	UpdatedAt time.Time `json:"updated_at"`
}

// TableName overrides gorm's default pluralisation (would be
// "book_statistics" anyway — explicit avoids surprises on rename).
func (BookStatistics) TableName() string { return "book_statistics" }

// BeforeCreate seeds the BookID (UUID) when empty. In normal flow the
// BookID is set explicitly by the aggregator (matching books.id), so this
// is a defensive fallback for direct construction.
func (b *BookStatistics) BeforeCreate(_ *gorm.DB) error {
	if b.BookID == "" {
		b.BookID = uuid.NewString()
	}
	return nil
}

// RatingAvg returns the average rating (sum / count), rounded to 2 decimals.
// Returns 0 when count is 0 to avoid division-by-zero. Mirrors the helper
// previously in book/model.go so the ToDTO migration is behaviour-identical.
func (b *BookStatistics) RatingAvg() float64 {
	if b == nil || b.RatingCount == 0 {
		return 0
	}
	avg := float64(b.RatingSum) / float64(b.RatingCount)
	// Round to 2 decimal places for clean JSON output.
	return float64(int64(avg*100)) / 100
}

// init registers the BookStatistics model with the database package so
// AutoMigrate picks it up when database.Connect runs. Idempotent.
func init() {
	database.RegisterModels(&BookStatistics{})
}
