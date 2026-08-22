// Package paragraph — model.go defines the GORM model for the Paragraph
// entity. A paragraph is a content block within a chapter; chapters are
// composed of ordered paragraphs. The Type field tags the paragraph's
// narrative role (narration, dialogue, action, scene_break, etc.).
package paragraph

import (
        "time"

        "github.com/google/uuid"
        "github.com/writwhit/backend/main/database"
        "github.com/writwhit/backend/main/dto"
        "gorm.io/gorm"
)

// Paragraph type constants. These are advisory tags — the column accepts
// any string, but the service may validate against this set if desired.
// TypeImage paragraphs carry an image (MediaURL) instead of text content;
// this supports light-novel style chapters where a paragraph can be either
// prose or an illustration.
const (
        TypeNarration  = "narration"
        TypeDialogue   = "dialogue"
        TypeAction     = "action"
        TypeSceneBreak = "scene_break"
        TypeNote       = "note"
        TypeImage      = "image"
)

// Paragraph is the GORM model for the paragraphs table.
type Paragraph struct {
        ID        string         `gorm:"primaryKey;type:text" json:"id"`
        ChapterID string         `gorm:"size:36;not null;index" json:"chapter_id"`
        Content   string         `gorm:"type:text" json:"content"`           // text content (empty when Type == "image")
        MediaURL  string         `gorm:"type:text" json:"media_url"`         // image URL (populated when Type == "image")
        Type      string         `gorm:"size:32;default:'narration'" json:"type"`
        Order     int            `gorm:"default:0;index" json:"order"`
        WordCount int            `gorm:"default:0" json:"word_count"`
        CommentCount int            `gorm:"default:0" json:"comment_count"`
        CreatedAt time.Time      `json:"created_at"`
        UpdatedAt time.Time      `json:"updated_at"`
        DeletedAt gorm.DeletedAt `gorm:"index" json:"-"`
}

// TableName returns the paragraphs table name.
func (Paragraph) TableName() string { return "paragraphs" }

// ToDTO converts the model into the canonical wire representation. Note
// that the dto deliberately omits WordCount (it's tracked on the model for
// aggregation into Chapter / Book word counts but not surfaced per
// paragraph to clients).
func (p *Paragraph) ToDTO() dto.ParagraphResponse {
        return dto.ParagraphResponse{
                ID:        p.ID,
                ChapterID: p.ChapterID,
                Content:   p.Content,
                MediaURL:  p.MediaURL,
                Type:      p.Type,
                Order:     p.Order,
                CommentCount: p.CommentCount,
                CreatedAt: p.CreatedAt,
                UpdatedAt: p.UpdatedAt,
        }
}

// BeforeCreate seeds the primary key and Type default.
func (p *Paragraph) BeforeCreate(tx *gorm.DB) error {
        if p.ID == "" {
                p.ID = uuid.NewString()
        }
        if p.Type == "" {
                p.Type = TypeNarration
        }
        return nil
}

// init registers the Paragraph model with the database package.
func init() {
        database.RegisterModels(&Paragraph{})
}
