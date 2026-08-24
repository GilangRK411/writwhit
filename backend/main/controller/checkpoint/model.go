// Package checkpoint — model.go defines the GORM model for the
// ChapterCheckpoint entity. A checkpoint is a point-in-time snapshot of a
// chapter's metadata and all its paragraphs, stored as a JSON blob.
//
// Checkpoints serve two purposes:
//   1. Autosave / version history — authors can restore previous versions.
//   2. Undo-restore safety — each restore creates a new "restore" checkpoint.
//
// The model self-registers with the database package via init() so AutoMigrate
// picks it up.
package checkpoint

import (
	"encoding/json"
	"time"

	"github.com/google/uuid"
	"github.com/writwhit/backend/main/database"
	"github.com/writwhit/backend/main/dto"
	"gorm.io/gorm"
)

// Label constants for checkpoint provenance.
const (
	LabelAuto    = "auto"
	LabelManual  = "manual"
	LabelRestore = "restore"
)

// ChapterCheckpoint is the GORM model for the chapter_checkpoints table.
type ChapterCheckpoint struct {
	ID                 string    `gorm:"primaryKey;type:text" json:"id"`
	ChapterID          string    `gorm:"size:36;not null;index:idx_checkpoint_chapter,priority:1;index" json:"chapter_id"`
	Label              string    `gorm:"size:32;default:'auto';index" json:"label"`
	Title              string    `gorm:"size:200" json:"title"`
	Summary            string    `gorm:"type:text" json:"summary"`
	ArcID              *string   `gorm:"size:36" json:"arc_id,omitempty"`
	ParagraphsSnapshot string    `gorm:"type:jsonb;not null" json:"-"`
	WordCount          int       `gorm:"default:0" json:"word_count"`
	ParagraphCount     int       `gorm:"default:0" json:"paragraph_count"`
	CreatedAt          time.Time `json:"created_at"`
}

// TableName returns the chapter_checkpoints table name.
func (ChapterCheckpoint) TableName() string { return "chapter_checkpoints" }

// ToSummary converts to a lightweight DTO for list endpoints.
// The paragraphs snapshot is excluded to keep list payloads small.
func (cp *ChapterCheckpoint) ToSummary() dto.CheckpointSummary {
	return dto.CheckpointSummary{
		ID:             cp.ID,
		ChapterID:      cp.ChapterID,
		Label:          cp.Label,
		Title:          cp.Title,
		WordCount:      cp.WordCount,
		ParagraphCount: cp.ParagraphCount,
		CreatedAt:      cp.CreatedAt,
	}
}

// ToResponse converts to the full DTO including the parsed paragraphs snapshot.
func (cp *ChapterCheckpoint) ToResponse() (dto.CheckpointResponse, error) {
	var items []dto.ParagraphSnapshotItem
	if err := json.Unmarshal([]byte(cp.ParagraphsSnapshot), &items); err != nil {
		// If unmarshal fails, return empty snapshot rather than erroring.
		items = []dto.ParagraphSnapshotItem{}
	}
	resp := dto.CheckpointResponse{
		ID:                cp.ID,
		ChapterID:         cp.ChapterID,
		Label:             cp.Label,
		Title:             cp.Title,
		Summary:           cp.Summary,
		ParagraphsSnapshot: items,
		WordCount:         cp.WordCount,
		ParagraphCount:    cp.ParagraphCount,
		CreatedAt:         cp.CreatedAt,
	}
	if cp.ArcID != nil {
		resp.ArcID = *cp.ArcID
	}
	return resp, nil
}

// BeforeCreate seeds the primary key and default label.
func (cp *ChapterCheckpoint) BeforeCreate(tx *gorm.DB) error {
	if cp.ID == "" {
		cp.ID = uuid.NewString()
	}
	if cp.Label == "" {
		cp.Label = LabelAuto
	}
	return nil
}

// init registers the ChapterCheckpoint model with the database package.
func init() {
	database.RegisterModels(&ChapterCheckpoint{})
}
