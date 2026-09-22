// Package readingprogress — model.go defines the GORM model for the
// chapter_reading_progress table, which tracks each (user, chapter) read
// pair: the % progress, when the read started, and when (if at all) the
// chapter was completed.
//
// The (user_id, chapter_id) composite primary key mirrors the natural
// identity of "a user's reading of a chapter": one row per pair, updated
// in place as the user reads further. book_id is denormalised (with index)
// so the Phase 2 aggregator can answer "how many unique users read this
// book?" via SELECT COUNT(DISTINCT user_id) WHERE book_id = ?.
package readingprogress

import (
	"time"

	"github.com/writwhit/backend/main/database"
	"gorm.io/gorm"
)

// ReadingProgress is the per-(user, chapter) read tracker.
type ReadingProgress struct {
	UserID      string     `gorm:"size:36;primaryKey;type:text" json:"user_id"`
	ChapterID   string     `gorm:"size:36;primaryKey;type:text" json:"chapter_id"`
	BookID      string     `gorm:"size:36;index" json:"book_id"`
	Progress    int        `gorm:"default:0" json:"progress"`
	ReadAt      time.Time  `json:"read_at"`
	CompletedAt *time.Time `json:"completed_at,omitempty"`
	CreatedAt   time.Time  `json:"created_at"`
	UpdatedAt   time.Time  `json:"updated_at"`
}

// TableName overrides gorm's default pluralisation.
func (ReadingProgress) TableName() string { return "chapter_reading_progress" }

// BeforeCreate is a no-op stub retained for symmetry with other models.
// The composite PK is required — callers MUST set UserID + ChapterID.
func (r *ReadingProgress) BeforeCreate(_ *gorm.DB) error { return nil }

// init registers the ReadingProgress model with the database package so
// AutoMigrate picks it up. Idempotent.
func init() {
	database.RegisterModels(&ReadingProgress{})
}

// ContinueReadingEntry is the wire representation of a single "continue
// reading" card. It is NOT a GORM model — it is a read-only projection
// produced by the ListContinueReading repo query, which joins
// chapter_reading_progress with books + chapters in a single SQL statement.
type ContinueReadingEntry struct {
	BookID       string `gorm:"column:book_id" json:"book_id"`
	BookTitle    string `gorm:"column:book_title" json:"book_title"`
	BookCoverURL string `gorm:"column:book_cover_url" json:"book_cover_url"`
	ChapterID    string `gorm:"column:chapter_id" json:"chapter_id"`
	ChapterTitle string `gorm:"column:chapter_title" json:"chapter_title"`
	ChapterOrder int    `gorm:"column:chapter_order" json:"chapter_order"`
	Progress int `gorm:"column:progress" json:"progress"`
	Completed   bool       `gorm:"column:completed" json:"completed"`
	ReadAt      time.Time  `gorm:"column:read_at" json:"read_at"`
	CompletedAt *time.Time `gorm:"column:completed_at" json:"completed_at,omitempty"`
}
