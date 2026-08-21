// Package chapterupvote — model.go defines the GORM model for the chapter_upvotes
// table. Each row records that a user has upvoted a chapter. The composite
// unique index on (user_id, chapter_id) ensures each user upvotes each chapter
// at most once.
package chapterupvote

import (
	"time"

	"github.com/google/uuid"
	"github.com/writwhit/backend/main/database"
	"gorm.io/gorm"
)

// ChapterUpvote is the GORM model for the chapter_upvotes table.
type ChapterUpvote struct {
	ID         string         `gorm:"primaryKey;type:text" json:"id"`
	UserID     string         `gorm:"size:36;not null;uniqueIndex:idx_chapter_upvote_user_chapter,priority:1;index" json:"user_id"`
	ChapterID  string         `gorm:"size:36;not null;uniqueIndex:idx_chapter_upvote_user_chapter,priority:2;index" json:"chapter_id"`
	CreatedAt  time.Time      `json:"created_at"`
	UpdatedAt  time.Time      `json:"updated_at"`
	DeletedAt  gorm.DeletedAt `gorm:"index" json:"-"`
}

// TableName returns the chapter_upvotes table name.
func (ChapterUpvote) TableName() string { return "chapter_upvotes" }

// BeforeCreate seeds the primary key when empty.
func (l *ChapterUpvote) BeforeCreate(tx *gorm.DB) error {
	if l.ID == "" {
		l.ID = uuid.NewString()
	}
	return nil
}

// init registers the ChapterUpvote model with the database package so
// AutoMigrate picks it up.
func init() {
	database.RegisterModels(&ChapterUpvote{})
}