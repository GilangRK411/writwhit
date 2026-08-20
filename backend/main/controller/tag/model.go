// Package tag — model.go defines the GORM model for the Tag entity. Tags are
// USER-GENERATED: when a user creates/updates a book with a tag name that
// already exists, the existing tag is reused (upsert by name). This prevents
// duplicate tags like "magic" / "Magic" / "MAGIC" — all normalize to one row.
//
// click_count tracks how many times users have clicked this tag in the UI
// (raw count — every click increments). use_count is the denormalized number
// of books referencing this tag, maintained by the book service.
package tag

import (
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/writwhit/backend/main/database"
	"github.com/writwhit/backend/main/dto"
	"gorm.io/gorm"
)

// Tag is the GORM model for the tags table.
type Tag struct {
	ID          string         `gorm:"primaryKey;type:text" json:"id"`
	Name        string         `gorm:"size:32;uniqueIndex;not null" json:"name"`
	Slug        string         `gorm:"size:32;uniqueIndex;not null" json:"slug"`
	ClickCount  int            `gorm:"default:0;index" json:"click_count"`
	UseCount    int            `gorm:"default:0;index" json:"use_count"`
	CreatedAt   time.Time      `json:"created_at"`
	UpdatedAt   time.Time      `json:"updated_at"`
	DeletedAt   gorm.DeletedAt `gorm:"index" json:"-"`
}

// TableName returns the tags table name.
func (Tag) TableName() string { return "book_tags" }

// ToSummary converts the model into the lightweight wire representation used
// inside BookResponse and the tag list endpoint.
func (t *Tag) ToSummary() dto.TagSummary {
	return dto.TagSummary{
		ID:         t.ID,
		Name:       t.Name,
		Slug:       t.Slug,
		ClickCount: t.ClickCount,
		UseCount:   t.UseCount,
	}
}

// ToResponse is the full representation returned by GET /tags/:slug.
func (t *Tag) ToResponse() dto.TagResponse {
	return dto.TagResponse{
		ID:         t.ID,
		Name:       t.Name,
		Slug:       t.Slug,
		ClickCount: t.ClickCount,
		UseCount:   t.UseCount,
		CreatedAt:  t.CreatedAt,
		UpdatedAt:  t.UpdatedAt,
	}
}

// BeforeCreate seeds the primary key + slug when empty.
func (t *Tag) BeforeCreate(tx *gorm.DB) error {
	if t.ID == "" {
		t.ID = uuid.NewString()
	}
	if t.Slug == "" {
		t.Slug = Slugify(t.Name)
	}
	return nil
}

// Slugify converts a tag name into a URL-safe slug: lowercase, spaces →
// hyphens, non-alphanumeric characters removed.
func Slugify(name string) string {
	s := strings.ToLower(strings.TrimSpace(name))
	s = strings.ReplaceAll(s, " ", "-")
	var b strings.Builder
	for _, r := range s {
		if (r >= 'a' && r <= 'z') || (r >= '0' && r <= '9') || r == '-' {
			b.WriteRune(r)
		}
	}
	return b.String()
}

// init registers the Tag model with the database package so AutoMigrate
// picks it up.
func init() {
	database.RegisterModels(&Tag{})
}
