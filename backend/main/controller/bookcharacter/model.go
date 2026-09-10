// Package bookcharacter — model.go defines the GORM model for the
// BookCharacter entity. A book may have zero or more main characters (the
// feature is optional per book). Each character carries a name (required),
// an optional description, an optional role (e.g. "Protagonist",
// "Antagonist", "Mentor"), and an optional photo URL (populated via the
// photo-upload endpoint backed by Cloudinary).
//
// Authorisation follows the same pattern as chapters and arcs: only the
// book's author may create / update / delete characters. Reads are public
// (gated by the book's IsPublic flag at the handler / book-service layer).
//
// The model self-registers with the database package via init() so
// AutoMigrate picks it up without requiring the wiring layer to import
// every controller package explicitly.
package bookcharacter

import (
        "time"

        "github.com/google/uuid"
        "github.com/writwhit/backend/main/database"
        "github.com/writwhit/backend/main/dto"
        "gorm.io/gorm"
)

// BookCharacter is the GORM model for the book_characters table.
type BookCharacter struct {
        ID            string         `gorm:"primaryKey;type:text" json:"id"`
        BookID        string         `gorm:"size:36;not null;index" json:"book_id"`
        Name          string         `gorm:"size:200;not null" json:"name"`
        Description   string         `gorm:"type:text" json:"description"`
        Role          string         `gorm:"size:64" json:"role"`
        MoralAlignment string        `gorm:"size:64" json:"moral_alignment"`
        PhotoURL      string         `gorm:"size:500" json:"photo_url"`
        CreatedAt     time.Time      `json:"created_at"`
        UpdatedAt     time.Time      `json:"updated_at"`
        DeletedAt     gorm.DeletedAt `gorm:"index" json:"-"`
}

// TableName returns the book_characters table name.
func (BookCharacter) TableName() string { return "book_characters" }

// ToDTO converts the model into the canonical wire representation.
func (c *BookCharacter) ToDTO() dto.BookCharacterResponse {
        return dto.BookCharacterResponse{
                ID:            c.ID,
                BookID:        c.BookID,
                Name:          c.Name,
                Description:   c.Description,
                Role:          c.Role,
                MoralAlignment: c.MoralAlignment,
                PhotoURL:      c.PhotoURL,
                CreatedAt:     c.CreatedAt,
                UpdatedAt:     c.UpdatedAt,
        }
}

// BeforeCreate seeds the primary key (UUID) when empty.
func (c *BookCharacter) BeforeCreate(tx *gorm.DB) error {
        if c.ID == "" {
                c.ID = uuid.NewString()
        }
        return nil
}

// init registers the BookCharacter model with the database package so
// AutoMigrate picks it up. Idempotent.
func init() {
        database.RegisterModels(&BookCharacter{})
}
