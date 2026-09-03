// Package readingprogress — model.go defines the GORM model for the
// chapter_reading_progress table, which tracks each (user, chapter) read
// pair: the % progress, when the read started, and when (if at all) the
// chapter was completed.
//
// Phase 1 only creates the table (this file registers the model with the
// database package so AutoMigrate picks it up). Phase 2 will wire the
// repository + service and dispatch chapter.read events that drive the
// upserts here.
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
	UserID    string `gorm:"size:36;primaryKey;type:text" json:"user_id"`
	ChapterID string `gorm:"size:36;primaryKey;type:text" json:"chapter_id"`
	BookID    string `gorm:"size:36;index" json:"book_id"`
	Progress int `gorm:"default:0" json:"progress"`
	ReadAt time.Time `json:"read_at"`
	CompletedAt *time.Time `json:"completed_at,omitempty"`
	CreatedAt time.Time `json:"created_at"`
	UpdatedAt time.Time `json:"updated_at"`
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
