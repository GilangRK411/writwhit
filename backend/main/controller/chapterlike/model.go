// Package chapterlike — model.go defines the GORM model for the chapter_likes
// table. Each row records that a user has liked a chapter. The composite
// unique index on (user_id, chapter_id) ensures each user likes each chapter
// at most once.
package chapterlike

import (
	"time"

	"github.com/google/uuid"
	"github.com/writwhit/backend/main/database"
	"gorm.io/gorm"
)

// ChapterLike is the GORM model for the chapter_likes table.
type ChapterLike struct {
	ID         string         `gorm:"primaryKey;type:text" json:"id"`
	UserID     string         `gorm:"size:36;not null;uniqueIndex:idx_chapter_like_user_chapter,priority:1;index" json:"user_id"`
	ChapterID  string         `gorm:"size:36;not null;uniqueIndex:idx_chapter_like_user_chapter,priority:2;index" json:"chapter_id"`
	CreatedAt  time.Time      `json:"created_at"`
	UpdatedAt  time.Time      `json:"updated_at"`
	DeletedAt  gorm.DeletedAt `gorm:"index" json:"-"`
}

// TableName returns the chapter_likes table name.
func (ChapterLike) TableName() string { return "chapter_likes" }

// BeforeCreate seeds the primary key when empty.
func (l *ChapterLike) BeforeCreate(tx *gorm.DB) error {
	if l.ID == "" {
		l.ID = uuid.NewString()
	}
	return nil
}

// init registers the ChapterLike model with the database package so
// AutoMigrate picks it up.
func init() {
	database.RegisterModels(&ChapterLike{})
}
