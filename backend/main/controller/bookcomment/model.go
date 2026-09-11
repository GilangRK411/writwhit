// Package bookcomment — model.go defines the GORM model for the book_comments
// table. Each row is a user’s comment on a book.
package bookcomment

import (
        "time"

        "github.com/google/uuid"
        "github.com/writwhit/backend/main/database"
        "github.com/writwhit/backend/main/dto"
        "gorm.io/gorm"
)

// BookComment is the GORM model for the book_comments table.
type BookComment struct {
        ID        string         `gorm:"primaryKey;type:text" json:"id"`
        BookID    string         `gorm:"size:36;not null;index" json:"book_id"`
        ParentID  *string        `gorm:"size:36;index" json:"parent_id,omitempty"`
        Depth     int            `gorm:"default:0;not null" json:"depth"`
        UserID    string         `gorm:"size:36;not null;index" json:"user_id"`
        Content   string         `gorm:"type:text;not null" json:"content"`
        LikeCount int            `gorm:"default:0" json:"like_count"`
        CreatedAt time.Time      `json:"created_at"`
        UpdatedAt time.Time      `json:"updated_at"`
        DeletedAt gorm.DeletedAt `gorm:"index" json:"-"`
}

// TableName returns the book_comments table name.
func (BookComment) TableName() string { return "book_comments" }

// ToDTO converts the model into the canonical wire representation.
// The User field on the response is left zero-value; the service layer is
// responsible for stamping it from a UserResolver (this avoids the model
// package importing the user controller for the lookup).
func (c *BookComment) ToDTO() dto.BookCommentResponse {
        return dto.BookCommentResponse{
                ID:        c.ID,
                BookID:    c.BookID,
                ParentID:  c.ParentID,
                Depth:     c.Depth,
                UserID:    c.UserID,
                Content:   c.Content,
                LikeCount: c.LikeCount,
                CreatedAt: c.CreatedAt,
                UpdatedAt: c.UpdatedAt,
        }
}

// BeforeCreate seeds the primary key when empty.
func (c *BookComment) BeforeCreate(tx *gorm.DB) error {
        if c.ID == "" {
                c.ID = uuid.NewString()
        }
        return nil
}

// init registers the BookComment model with the database package so AutoMigrate
// picks it up.
func init() {
        database.RegisterModels(&BookComment{})
}
