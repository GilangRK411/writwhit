// Package popularity owns the Phase 3 popularity-scoring pipeline:
// The 6 component_* fields are CLUSTERS of the 11 raw signals:
//
//	component_likes    = W_like × normLikes + W_book × normBookmarks + W_upvote × normUpvotes
//	component_follows  = W_follow × normFollows
//	component_reads    = W_read × normReaders + W_chap × normChapterReads + W_prog × normProgress
//	component_through  = W_through × normReadThrough
//	component_rating   = W_rate × normRating + W_comm × normComments
//	component_velocity = W_vel × normVelocity
//
// Score = sum of all 6 components. This clustering keeps the schema compact
// (6 FLOAT columns vs 11) while preserving enough granularity for debugging
// "which cluster drives this book's popularity".
package popularity

import (
	"time"

	"github.com/google/uuid"
	"github.com/writwhit/backend/main/database"
	"gorm.io/gorm"
)

// BookPopularitySnapshot is the denormalised per-(book, window) score row.
// Upserted by the scorer worker; read by the popularity service for the
// /books/popular + /books/trending endpoints.
type BookPopularitySnapshot struct {
	ID                string    `gorm:"primaryKey;type:text" json:"id"`
	BookID            string    `gorm:"size:36;not null;uniqueIndex:idx_pop_book_window,priority:1" json:"book_id"`
	Window            string    `gorm:"size:16;not null;uniqueIndex:idx_pop_book_window,priority:2;index:idx_pop_window_score,priority:1" json:"window"`
	Score             float64   `gorm:"not null;index:idx_pop_window_score,priority:2" json:"score"`
	ComponentLikes    float64   `json:"component_likes"`
	ComponentFollows  float64   `json:"component_follows"`
	ComponentReads    float64   `json:"component_reads"`
	ComponentThrough  float64   `json:"component_through"`
	ComponentRating   float64   `json:"component_rating"`
	ComponentVelocity float64   `json:"component_velocity"`
	EventsCount       int       `gorm:"default:0" json:"events_count"`
	WeightVersion     int       `gorm:"not null;default:1" json:"weight_version"`
	ComputedAt        time.Time `gorm:"not null" json:"computed_at"`
	CreatedAt         time.Time `json:"created_at"`
	UpdatedAt         time.Time `json:"updated_at"`
}

// TableName overrides gorm's default pluralisation.
func (BookPopularitySnapshot) TableName() string { return "book_popularity_snapshots" }

// BeforeCreate seeds the primary key (UUID) when the caller didn't set it.
func (b *BookPopularitySnapshot) BeforeCreate(_ *gorm.DB) error {
	if b.ID == "" {
		b.ID = uuid.NewString()
	}
	return nil
}

// init registers the model with the database package so AutoMigrate picks
// it up when database.Connect runs. Idempotent.
func init() {
	database.RegisterModels(&BookPopularitySnapshot{})
}
