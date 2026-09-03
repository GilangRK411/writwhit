// Package event — model.go defines the GORM model for the book_events table,
// the append-only event log backing the recorder subscriber. The recorder
// inserts one row per dispatched event; the table is later queried by the
// Phase 3 scorer to compute popular-score snapshots over time windows.
//
// Partitioning / archival strategy (production):
//   - Partition by month (PostgreSQL native partitioning on created_at).
//   - Archive partitions older than 90 days to cold storage (S3/GCS) — the
//     pre-computed book_popularity_snapshots retain the aggregated value,
//     so raw events are not needed for hot queries.
//
// The model self-registers with the database package via init() so the
// AutoMigrate in database.Connect picks it up.
package event

import (
        "encoding/json"
        "time"

        "github.com/google/uuid"
        "github.com/writwhit/backend/main/database"
        "gorm.io/gorm"
)

// BookEvent is the append-only row for the book_events table.
type BookEvent struct {
        ID string `gorm:"primaryKey;type:text" json:"id"`
        Type string `gorm:"size:64;not null;index" json:"type"`
        BookID string `gorm:"size:36;index:idx_book_events_book_time,priority:1" json:"book_id,omitempty"`
        ChapterID string `gorm:"size:36" json:"chapter_id,omitempty"`
        UserID string `gorm:"size:36" json:"user_id,omitempty"`
        TargetUserID string `gorm:"size:36" json:"target_user_id,omitempty"`
        Metadata json.RawMessage `gorm:"type:jsonb" json:"metadata,omitempty"`
        BotScore float64 `gorm:"default:0" json:"bot_score,omitempty"`
        CreatedAt time.Time `gorm:"index:idx_book_events_book_time,priority:2;not null" json:"created_at"`
}

// TableName overrides gorm's default pluralisation.
func (BookEvent) TableName() string { return "book_events" }

// BeforeCreate seeds the primary key (UUID) when the caller didn't set it.
// CreatedAt is left to gorm's auto-create-timestamp behaviour (it stamps
// on insert when the field is zero). We intentionally DO NOT stamp it here
// so the recorder can backfill from the Event.Timestamp (preserving the
// original dispatch time, which may differ from DB insert time by the
// worker-pool queue depth).
func (b *BookEvent) BeforeCreate(_ *gorm.DB) error {
        if b.ID == "" {
                b.ID = uuid.NewString()
        }
        return nil
}

// init registers the BookEvent model with the database package so
// AutoMigrate picks it up. Idempotent.
func init() {
        database.RegisterModels(&BookEvent{})
}
