// Package chapter — model.go defines the GORM model for the Chapter entity.
// A chapter belongs to a book and is the immediate parent of paragraphs.
// Chapters may optionally belong to an arc (ArcID is a pointer so it can be
// null in the DB). The model self-registers with the database package.
package chapter

import (
        "time"

        "github.com/google/uuid"
        "github.com/writwhit/backend/main/database"
        "github.com/writwhit/backend/main/dto"
        "gorm.io/gorm"
)

// Status constants for the Chapter.Status column. Using string constants
// (rather than a typed enum) keeps the column directly queryable and avoids
// a marshaller.
const (
        StatusDraft     = "draft"
        StatusPublished = "published"
        StatusArchived  = "archived"
)

// Chapter is the GORM model for the chapters table.
type Chapter struct {
        ID          string         `gorm:"primaryKey;type:text" json:"id"`
        BookID      string         `gorm:"size:36;not null;index" json:"book_id"`
        Title       string         `gorm:"size:200;not null" json:"title"`
        Summary     string         `gorm:"type:text" json:"summary"`
        CoverURL    string         `gorm:"size:500" json:"cover_url"`
        ArcID       *string        `gorm:"size:36;index" json:"arc_id,omitempty"`
        Order       int            `gorm:"default:0;index" json:"order"`
        Status      string         `gorm:"size:20;default:'draft';index" json:"status"`
        WordCount   int            `gorm:"default:0" json:"word_count"`
        UpvoteCount  int            `gorm:"default:0" json:"upvote_count"`
        CommentCount int            `gorm:"default:0" json:"comment_count"`
        PublishedAt  *time.Time     `json:"published_at,omitempty"`
        CreatedAt   time.Time      `json:"created_at"`
        UpdatedAt   time.Time      `json:"updated_at"`
        DeletedAt   gorm.DeletedAt `gorm:"index" json:"-"`
}

// TableName returns the chapters table name.
func (Chapter) TableName() string { return "chapters" }

// ToDTO converts the model into the canonical wire representation. The
// ArcID pointer is dereferenced to a string (empty when nil); the dto layer
// uses `omitempty` so the field is omitted from the JSON when empty.
func (ch *Chapter) ToDTO() dto.ChapterResponse {
        resp := dto.ChapterResponse{
                ID:        ch.ID,
                BookID:    ch.BookID,
                Title:     ch.Title,
                Summary:   ch.Summary,
                CoverURL:  ch.CoverURL,
                Status:    ch.Status,
                Order:     ch.Order,
                WordCount: ch.WordCount,
                UpvoteCount: ch.UpvoteCount,
                CreatedAt: ch.CreatedAt,
                UpdatedAt: ch.UpdatedAt,
        }
        if ch.ArcID != nil {
                resp.ArcID = *ch.ArcID
        }
        return resp
}

// BeforeCreate seeds the primary key and defaults.
func (ch *Chapter) BeforeCreate(tx *gorm.DB) error {
        if ch.ID == "" {
                ch.ID = uuid.NewString()
        }
        if ch.Status == "" {
                ch.Status = StatusDraft
        }
        return nil
}

// init registers the Chapter model with the database package.
func init() {
        database.RegisterModels(&Chapter{})
}