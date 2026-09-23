// Package popularity owns the popularity-scoring pipeline:
//   - model.go    — snapshot table model
//   - weights.go  — per-window weight tables + WeightVersion
//   - repo.go     — Repository (upsert + list by sort mode)
//   - signals.go  — decay/bayesian/readThrough/velocity computation
//   - scorer.go    — background worker (tiered: 1d=5min, 7d=15min, 30d=60min, all=120min)
//   - service.go   — read-side service
//   - handler.go   — HTTP handlers (popular/trending/hot/rising/top-rated/discussed/finished/new)
//
// Snapshot: 1 row per (book_id, window). Upserted by scorer. Score = sum of
// 7 component clusters. weight_version invalidates old snapshots when weights
// change. events_count is a confidence metric for low-sample filtering.
package popularity

import (
	"time"

	"github.com/google/uuid"
	"github.com/writwhit/backend/main/database"
	"gorm.io/gorm"
)

// BookPopularitySnapshot is the per-(book, window) score row.
type BookPopularitySnapshot struct {
	ID                  string    `gorm:"primaryKey;type:text" json:"id"`
	BookID              string    `gorm:"size:36;not null;uniqueIndex:idx_pop_book_window,priority:1" json:"book_id"`
	Window              string    `gorm:"size:16;not null;uniqueIndex:idx_pop_book_window,priority:2;index:idx_pop_window_score,priority:1" json:"window"`
	Score               float64   `gorm:"not null;index:idx_pop_window_score,priority:2" json:"score"`
	ComponentLikes      float64   `json:"component_likes"`
	ComponentFollows    float64   `json:"component_follows"`
	ComponentReads      float64   `json:"component_reads"`
	ComponentThrough    float64   `json:"component_through"`
	ComponentRating     float64   `json:"component_rating"`
	ComponentDiscussion float64   `json:"component_discussion"`
	ComponentVelocity   float64   `json:"component_velocity"`
	EventsCount         int       `gorm:"default:0" json:"events_count"`
	WeightVersion       int       `gorm:"not null;default:1" json:"weight_version"`
	ComputedAt          time.Time `gorm:"not null" json:"computed_at"`
	CreatedAt           time.Time `json:"created_at"`
	UpdatedAt           time.Time `json:"updated_at"`
}

func (BookPopularitySnapshot) TableName() string { return "book_popularity_snapshots" }

func (b *BookPopularitySnapshot) BeforeCreate(_ *gorm.DB) error {
	if b.ID == "" {
		b.ID = uuid.NewString()
	}
	return nil
}

func init() { database.RegisterModels(&BookPopularitySnapshot{}) }
