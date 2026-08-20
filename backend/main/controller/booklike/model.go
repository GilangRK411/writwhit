// Package booklike — model.go defines the GORM model for the book_likes table.
// Each row records that a user has liked a book. The composite unique index on
// (user_id, book_id) ensures each user likes each book at most once.
package booklike

import (
	"time"

	"github.com/google/uuid"
	"github.com/writwhit/backend/main/database"
	"gorm.io/gorm"
)

// BookLike is the GORM model for the book_likes table.
type BookLike struct {
	ID        string         `gorm:"primaryKey;type:text" json:"id"`
	UserID    string         `gorm:"size:36;not null;uniqueIndex:idx_book_like_user_book,priority:1;index" json:"user_id"`
	BookID    string         `gorm:"size:36;not null;uniqueIndex:idx_book_like_user_book,priority:2;index" json:"book_id"`
	CreatedAt time.Time      `json:"created_at"`
	UpdatedAt time.Time      `json:"updated_at"`
	DeletedAt gorm.DeletedAt `gorm:"index" json:"-"`
}

// TableName returns the book_likes table name.
func (BookLike) TableName() string { return "book_likes" }

// BeforeCreate seeds the primary key when empty.
func (l *BookLike) BeforeCreate(tx *gorm.DB) error {
	if l.ID == "" {
		l.ID = uuid.NewString()
	}
	return nil
}

// init registers the BookLike model with the database package so AutoMigrate
// picks it up.
func init() {
	database.RegisterModels(&BookLike{})
}
