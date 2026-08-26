// Package chaptercomment — model.go defines the GORM model for the chapter_comments
// table. Each row is a user's comment on a chapter.
package chaptercomment

import (
	"time"

	"github.com/google/uuid"
	"github.com/writwhit/backend/main/database"
	"gorm.io/gorm"
)

// ChapterComment is the GORM model for the chapter_comments table.
type ChapterComment struct {
	ID        string         `gorm:"primaryKey;type:text" json:"id"`
	ChapterID string         `gorm:"size:36;not null;index" json:"chapter_id"`
	ParentID  *string        `gorm:"size:36;index" json:"parent_id,omitempty"`
	UserID    string         `gorm:"size:36;not null;index" json:"user_id"`
	Content   string         `gorm:"type:text;not null" json:"content"`
	CreatedAt time.Time      `json:"created_at"`
	UpdatedAt time.Time      `json:"updated_at"`
	DeletedAt gorm.DeletedAt `gorm:"index" json:"-"`
}

// TableName returns the chapter_comments table name.
func (ChapterComment) TableName() string { return "chapter_comments" }

// BeforeCreate seeds the primary key when empty.
func (c *ChapterComment) BeforeCreate(tx *gorm.DB) error {
	if c.ID == "" {
		c.ID = uuid.NewString()
	}
	return nil
}

// init registers the ChapterComment model with the database package so AutoMigrate
// picks it up.
func init() {
	database.RegisterModels(&ChapterComment{})
}
