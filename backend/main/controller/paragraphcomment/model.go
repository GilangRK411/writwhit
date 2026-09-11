// Package paragraphcomment — model.go defines the GORM model for the paragraph_comments
// table. Each row is a user's comment on a paragraph.
package paragraphcomment

import (
        "time"

        "github.com/google/uuid"
        "github.com/writwhit/backend/main/database"
        "github.com/writwhit/backend/main/dto"
        "gorm.io/gorm"
)

// ParagraphComment is the GORM model for the paragraph_comments table.
type ParagraphComment struct {
        ID          string         `gorm:"primaryKey;type:text" json:"id"`
        ParagraphID string         `gorm:"size:36;not null;index" json:"paragraph_id"`
        ParentID    *string        `gorm:"size:36;index" json:"parent_id,omitempty"`
        UserID      string         `gorm:"size:36;not null;index" json:"user_id"`
        Content     string         `gorm:"type:text;not null" json:"content"`
        LikeCount   int            `gorm:"default:0" json:"like_count"`
        CreatedAt   time.Time      `json:"created_at"`
        UpdatedAt   time.Time      `json:"updated_at"`
        DeletedAt   gorm.DeletedAt `gorm:"index" json:"-"`
}

// TableName returns the paragraph_comments table name.
func (ParagraphComment) TableName() string { return "paragraph_comments" }

// ToDTO converts the model into the canonical wire representation.
// The User field on the response is left zero-value; the service layer is
// responsible for stamping it from a UserResolver.
func (c *ParagraphComment) ToDTO() dto.ParagraphCommentResponse {
        return dto.ParagraphCommentResponse{
                ID:          c.ID,
                ParagraphID: c.ParagraphID,
                ParentID:    c.ParentID,
                UserID:      c.UserID,
                Content:     c.Content,
                LikeCount:   c.LikeCount,
                CreatedAt:   c.CreatedAt,
                UpdatedAt:   c.UpdatedAt,
        }
}

// BeforeCreate seeds the primary key when empty.
func (c *ParagraphComment) BeforeCreate(tx *gorm.DB) error {
        if c.ID == "" {
                c.ID = uuid.NewString()
        }
        return nil
}

// init registers the ParagraphComment model with the database package so AutoMigrate
// picks it up.
func init() {
        database.RegisterModels(&ParagraphComment{})
}
