// Package commentlike — model.go defines the GORM model for the
// comment_likes table. Each row records that a user has liked a comment.
// The comment_type column discriminates between book, chapter, and paragraph
// comments, so a single table serves all three domains.
// The composite unique index on (user_id, comment_type, comment_id) ensures
// each user likes each comment at most once.
package commentlike

import (
	"time"

	"github.com/google/uuid"
	"github.com/writwhit/backend/main/database"
	"gorm.io/gorm"
)

// Valid comment types.
const (
	CommentTypeBook      = "book"
	CommentTypeChapter   = "chapter"
	CommentTypeParagraph = "paragraph"
)

// CommentLike is the GORM model for the comment_likes table.
type CommentLike struct {
	ID          string         `gorm:"primaryKey;type:text" json:"id"`
	UserID      string         `gorm:"size:36;not null;uniqueIndex:idx_cl_user_type_comment,priority:1;index" json:"user_id"`
	CommentType string         `gorm:"size:20;not null;uniqueIndex:idx_cl_user_type_comment,priority:2" json:"comment_type"`
	CommentID   string         `gorm:"size:36;not null;uniqueIndex:idx_cl_user_type_comment,priority:3;index" json:"comment_id"`
	CreatedAt   time.Time      `json:"created_at"`
	UpdatedAt   time.Time      `json:"updated_at"`
	DeletedAt   gorm.DeletedAt `gorm:"index" json:"-"`
}

// TableName returns the comment_likes table name.
func (CommentLike) TableName() string { return "comment_likes" }

// BeforeCreate seeds the primary key when empty.
func (l *CommentLike) BeforeCreate(tx *gorm.DB) error {
	if l.ID == "" {
		l.ID = uuid.NewString()
	}
	return nil
}

// init registers the CommentLike model with the database package so AutoMigrate
// picks it up.
func init() {
	database.RegisterModels(&CommentLike{})
}
