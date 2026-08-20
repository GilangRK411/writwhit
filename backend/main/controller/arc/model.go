// Package arc — model.go defines the GORM model for the Arc entity. An arc
// is a narrative grouping within a book (e.g. "The Winter Arc"); chapters
// may optionally be tagged with an ArcID to indicate membership. Arcs are
// used by clients to surface thematic structure without affecting reading
// order (chapters stay linear; arcs are a presentation overlay).
package arc

import (
	"time"

	"github.com/google/uuid"
	"github.com/writwhit/backend/main/database"
	"github.com/writwhit/backend/main/dto"
	"gorm.io/gorm"
)

// Arc is the GORM model for the arcs table.
type Arc struct {
	ID           string         `gorm:"primaryKey;type:text" json:"id"`
	BookID       string         `gorm:"size:36;not null;index" json:"book_id"`
	Title        string         `gorm:"size:200;not null" json:"title"`
	Description  string         `gorm:"type:text" json:"description"`
	Color        string         `gorm:"size:9" json:"color"` // hex like "#1f77b4"
	Order        int            `gorm:"default:0;index" json:"order"`
	ChapterCount int            `gorm:"default:0" json:"chapter_count"`
	CreatedAt    time.Time      `json:"created_at"`
	UpdatedAt    time.Time      `json:"updated_at"`
	DeletedAt    gorm.DeletedAt `gorm:"index" json:"-"`
}

// TableName returns the arcs table name.
func (Arc) TableName() string { return "arcs" }

// ToDTO converts the model into the canonical wire representation.
func (a *Arc) ToDTO() dto.ArcResponse {
	return dto.ArcResponse{
		ID:           a.ID,
		BookID:       a.BookID,
		Title:        a.Title,
		Description:  a.Description,
		Color:        a.Color,
		Order:        a.Order,
		ChapterCount: a.ChapterCount,
		CreatedAt:    a.CreatedAt,
		UpdatedAt:    a.UpdatedAt,
	}
}

// BeforeCreate seeds the primary key and Order default.
func (a *Arc) BeforeCreate(tx *gorm.DB) error {
	if a.ID == "" {
		a.ID = uuid.NewString()
	}
	return nil
}

// init registers the Arc model with the database package.
func init() {
	database.RegisterModels(&Arc{})
}
