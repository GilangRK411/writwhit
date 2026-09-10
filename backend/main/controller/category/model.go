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
	Color       string         `gorm:"size:9" json:"color"`
	Icon        string         `gorm:"size:64" json:"icon"`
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
	{Name: "Fantasy", Description: "Tales of magic, mythical creatures, and boundlessly imaginative worlds.", Color: "#8B5CF6", Icon: "sword", SortOrder: 1},
	{Name: "Science Fiction", Description: "Speculative tales exploring futuristic science, advanced technology, and space exploration.", Color: "#3B82F6", Icon: "rocket", SortOrder: 2},
	{Name: "Romance", Description: "Heartfelt narratives centered on love, deep emotional connections, and romantic journeys.", Color: "#EC4899", Icon: "heart", SortOrder: 3},
	{Name: "Mystery", Description: "Suspenseful investigations focused on solving complex puzzles and uncovering hidden truths.", Color: "#6B7280", Icon: "search", SortOrder: 4},
	{Name: "Horror", Description: "Dark stories crafted to frighten, disturb, and evoke intense psychological dread.", Color: "#1F2937", Icon: "ghost", SortOrder: 5},
	{Name: "Adventure", Description: "Thrilling journeys, epic quests, and daring exploits in unknown lands.", Color: "#10B981", Icon: "compass", SortOrder: 6},
	{Name: "Drama", Description: "Character-driven narratives emphasizing realistic conflict and deep emotional stakes.", Color: "#F59E0B", Icon: "masks", SortOrder: 7},
	{Name: "Comedy", Description: "Lighthearted, amusing stories designed to entertain and evoke laughter.", Color: "#FCD34D", Icon: "smile", SortOrder: 8},
	{Name: "Slice of Life", Description: "Grounded stories capturing the quiet beauty and struggles of everyday moments.", Color: "#A7F3D0", Icon: "coffee", SortOrder: 9},
	{Name: "Fable", Description: "Timeless tales and moral lessons, often conveyed through anthropomorphic animals.", Color: "#D1A65A", Icon: "book-open", SortOrder: 10},
	{Name: "Historical", Description: "Chronicles of the past rooted in real eras, events, and historical accuracy.", Color: "#92400E", Icon: "landmark", SortOrder: 11},
	{Name: "Thriller", Description: "Gripping, high-stakes narratives packed with intense tension and relentless suspense.", Color: "#DC2626", Icon: "bolt", SortOrder: 12},
	{Name: "Action", Description: "Adrenaline-fueled stories featuring intense combat, physical challenges, and epic battles.", Color: "#EA580C", Icon: "flame", SortOrder: 13},
	{Name: "Historical Fiction", Description: "Fictional characters and dramas seamlessly woven into authentic historical periods.", Color: "#78350F", Icon: "scroll", SortOrder: 14},
	{Name: "Isekai", Description: "Adventures of protagonists transported, summoned, or reincarnated into fantastical alternate worlds.", Color: "#7C3AED", Icon: "door-open", SortOrder: 15},
	{Name: "Dystopian", Description: "Visions of oppressive societies grappling with extreme social or technological decay.", Color: "#475569", Icon: "building", SortOrder: 16},
	{Name: "Apocalyptic", Description: "Grim tales of survival following the catastrophic collapse and destruction of civilization.", Color: "#991B1B", Icon: "skull", SortOrder: 17},
	{Name: "Supernatural", Description: "Mystical tales involving ghosts, vampires, and otherworldly forces hidden in plain sight.", Color: "#5B21B6", Icon: "moon", SortOrder: 18},
	{Name: "LitRPG", Description: "Interactive narratives blending classic storytelling with video game mechanics and progression systems.", Color: "#059669", Icon: "gamepad", SortOrder: 19},
	{Name: "Martial Arts", Description: "Epic sagas of combat mastery, spiritual cultivation, and martial honor.", Color: "#B91C1C", Icon: "yin-yang", SortOrder: 20},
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
