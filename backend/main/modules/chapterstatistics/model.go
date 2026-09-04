// Package chapterstatistics — model.go defines the GORM model for the
// chapter_statistics table, the denormalised per-chapter counters that
// track engagement on an individual chapter.
//
// Design rationale — why a separate table (vs columns on chapters):
//   1. Separation of concerns: chapters holds editorial data (title,
//      summary, cover, order, status), chapter_statistics holds derived
//      state (engagement counters + the recomputed word_count). They
//      change at different rates and for different reasons.
//   2. Write amplification: every upvote / comment / read / paragraph
//      edit bumps a counter or the word count. Keeping these on a separate
//      row avoids rewriting the (larger) chapters row + invalidating its
//      indexes on every engagement.
//   3. Schema evolution: new counters (e.g. read_through_count) can be added
//      here without touching the chapters migration.
//
// This table supersedes the upvote_count + comment_count + word_count columns
// that previously lived on the chapters table, and also absorbs the per-chapter
// engagement counters that were previously (incorrectly) aggregated on
// book_statistics (unique_reader_count, total_chapter_reads,
// chapter_upvote_count, chapter_comment_count). Those counters are
// inherently per-chapter, so they belong here.
//
// Lifecycle: the row is created lazily by the event aggregator when the
// first engagement event for a chapter arrives, or eagerly by the
// chapterupvote / chaptercomment adjusters via GetOrCreate when the first
// upvote / comment lands. It is deleted when the chapter is hard-deleted
// (a future BookDeleted-style cascade; for now chapters use soft-delete so
// the statistics row persists and is orphan-safe).
//
// The model self-registers with the database package via init() so the
// AutoMigrate in database.Connect picks it up.
package chapterstatistics

import (
        "time"

        "github.com/google/uuid"
        "github.com/writwhit/backend/main/database"
        "gorm.io/gorm"
)

// ChapterStatistics is the denormalised counter row for a single chapter.
// There is a 1:1 relationship with chapters (ChapterID is the primary key —
// same as chapters.id). We use ChapterID (not a separate surrogate id) so
// the aggregator / adjusters can upsert with a single ON CONFLICT clause.
type ChapterStatistics struct {
        ChapterID          string    `gorm:"primaryKey;type:text" json:"chapter_id"`
        UniqueReaderCount  int64     `gorm:"default:0" json:"unique_reader_count"`
        TotalChapterReads  int64     `gorm:"default:0" json:"total_chapter_reads"`
        UpvoteCount        int64     `gorm:"default:0" json:"upvote_count"`
        CommentCount       int64     `gorm:"default:0" json:"comment_count"`
        WordCount          int64     `gorm:"default:0" json:"word_count"`
        LastActivityAt     time.Time `gorm:"index" json:"last_activity_at"`
        CreatedAt          time.Time `json:"created_at"`
        UpdatedAt          time.Time `json:"updated_at"`
}

// TableName overrides gorm's default pluralisation.
func (ChapterStatistics) TableName() string { return "chapter_statistics" }

// BeforeCreate seeds the ChapterID (UUID) when empty. In normal flow the
// ChapterID is set explicitly by the aggregator / adjuster (matching
// chapters.id), so this is a defensive fallback for direct construction.
func (c *ChapterStatistics) BeforeCreate(_ *gorm.DB) error {
        if c.ChapterID == "" {
                c.ChapterID = uuid.NewString()
        }
        return nil
}

// init registers the ChapterStatistics model with the database package so
// AutoMigrate picks it up when database.Connect runs. Idempotent.
func init() {
        database.RegisterModels(&ChapterStatistics{})
}
