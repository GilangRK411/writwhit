// Package category — model.go defines the GORM model for the Category entity
// plus the BookCategory junction table. Categories are PREDEFINED (seeded at
// startup from the PredefinedCategories list below) — users pick from the
// existing set rather than creating new ones. The use_count column is a
// denormalized counter of how many books reference this category, maintained
// by the book service on create / update / delete.
//
// Tags (controller/tag) are the user-generated counterpart: free-form strings
// upserted by name. The semantic distinction is:
//   - Category = broad topic (Fantasy, Romance, Sci-Fi) — predefined
//   - Tags     = specific topic (magic, dragons) — user-generated
package category

import (
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/writwhit/backend/main/database"
	"github.com/writwhit/backend/main/dto"
	"gorm.io/gorm"
)

// Category is the GORM model for the categories table.
type Category struct {
	ID          string         `gorm:"primaryKey;type:text" json:"id"`
	Name        string         `gorm:"size:64;uniqueIndex;not null" json:"name"`
	Slug        string         `gorm:"size:64;uniqueIndex;not null" json:"slug"`
	Description string         `gorm:"type:text" json:"description"`
	Color       string         `gorm:"size:9" json:"color"`  // hex like "#1f77b4"
	Icon        string         `gorm:"size:64" json:"icon"`  // frontend icon name
	UseCount    int            `gorm:"default:0;index" json:"use_count"`
	SortOrder   int            `gorm:"default:0;index" json:"sort_order"`
	IsActive    bool           `gorm:"default:true;index" json:"is_active"`
	CreatedAt   time.Time      `json:"created_at"`
	UpdatedAt   time.Time      `json:"updated_at"`
	DeletedAt   gorm.DeletedAt `gorm:"index" json:"-"`
}

// TableName returns the categories table name.
func (Category) TableName() string { return "book_categories" }

// ToSummary converts the model into the lightweight wire representation used
// inside BookResponse and the category list endpoint.
func (c *Category) ToSummary() dto.CategorySummary {
	return dto.CategorySummary{
		ID:          c.ID,
		Name:        c.Name,
		Slug:        c.Slug,
		Description: c.Description,
		Color:       c.Color,
		Icon:        c.Icon,
		UseCount:    c.UseCount,
	}
}

// ToResponse is the full representation returned by GET /categories/:slug.
func (c *Category) ToResponse() dto.CategoryResponse {
	return dto.CategoryResponse{
		ID:          c.ID,
		Name:        c.Name,
		Slug:        c.Slug,
		Description: c.Description,
		Color:       c.Color,
		Icon:        c.Icon,
		UseCount:    c.UseCount,
		SortOrder:   c.SortOrder,
		IsActive:    c.IsActive,
		CreatedAt:   c.CreatedAt,
		UpdatedAt:   c.UpdatedAt,
	}
}

// BeforeCreate seeds the primary key + slug when empty.
func (c *Category) BeforeCreate(tx *gorm.DB) error {
	if c.ID == "" {
		c.ID = uuid.NewString()
	}
	if c.Slug == "" {
		c.Slug = Slugify(c.Name)
	}
	return nil
}

// --- Predefined categories ---
//
// PredefinedCategories is the seed list applied on startup (idempotent —
// existing categories are left untouched, missing ones are inserted). To add
// more categories, append to this list and restart the server.

// PredefinedCategory is the seed record for a predefined category.
type PredefinedCategory struct {
	Name        string
	Description string
	Color       string
	Icon        string
	SortOrder   int
}

// PredefinedCategories is the canonical list of predefined categories shipped
// with writwhit. Add entries here to introduce new categories — the seed
// logic on startup will insert any missing ones idempotently.
var PredefinedCategories = []PredefinedCategory{
	{Name: "Fantasy", Description: "Stories featuring magic, mythical creatures, and imaginative worlds.", Color: "#8B5CF6", Icon: "sword", SortOrder: 1},
	{Name: "Science Fiction", Description: "Futuristic science, technology, space exploration, and speculative futures.", Color: "#3B82F6", Icon: "rocket", SortOrder: 2},
	{Name: "Romance", Description: "Stories centered on romantic relationships and emotional connections.", Color: "#EC4899", Icon: "heart", SortOrder: 3},
	{Name: "Mystery", Description: "Investigations, puzzles, and uncovering hidden truths.", Color: "#6B7280", Icon: "search", SortOrder: 4},
	{Name: "Horror", Description: "Stories designed to frighten, disturb, or create suspense.", Color: "#1F2937", Icon: "ghost", SortOrder: 5},
	{Name: "Adventure", Description: "Exciting journeys, quests, and daring exploits.", Color: "#10B981", Icon: "compass", SortOrder: 6},
	{Name: "Drama", Description: "Character-driven stories with emotional depth and conflict.", Color: "#F59E0B", Icon: "masks", SortOrder: 7},
	{Name: "Comedy", Description: "Humorous stories intended to entertain and amuse.", Color: "#FCD34D", Icon: "smile", SortOrder: 8},
	{Name: "Slice of Life", Description: "Everyday experiences and ordinary moments.", Color: "#A7F3D0", Icon: "coffee", SortOrder: 9},
	{Name: "Fable", Description: "Short stories with moral lessons, often featuring animals.", Color: "#D1A65A", Icon: "book-open", SortOrder: 10},
	{Name: "Historical", Description: "Stories set in the past, often with historical accuracy.", Color: "#92400E", Icon: "landmark", SortOrder: 11},
	{Name: "Thriller", Description: "Fast-paced stories with tension, suspense, and high stakes.", Color: "#DC2626", Icon: "bolt", SortOrder: 12},
}

// Slugify converts a name into a URL-safe slug: lowercase, spaces → hyphens,
// non-alphanumeric characters removed.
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

// init registers the Category model with the database package so AutoMigrate
// picks it up.
func init() {
	database.RegisterModels(&Category{})
}
