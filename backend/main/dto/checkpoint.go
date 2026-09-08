// Package dto — checkpoint.go defines request/response DTOs for the
// chapter checkpoint (autosave / version history) feature.
package dto

import "time"

// CreateCheckpointRequest is the body of POST /chapters/:id/checkpoints.
// The server snapshots the current chapter + paragraphs from the DB;
// the client only specifies the label ("auto" or "manual").
// Body is optional — omitting it defaults to label "auto".
type CreateCheckpointRequest struct {
        Label string `json:"label" binding:"omitempty,oneof=auto manual"`
}

// CheckpointResponse is the full checkpoint representation returned by
// GET /chapters/:id/checkpoints/:checkpointId and GET /latest.
// Includes the full paragraphs snapshot so the frontend can render a preview.
type CheckpointResponse struct {
        ID                 string                  `json:"id"`
        ChapterID          string                  `json:"chapter_id"`
        Label              string                  `json:"label"`
        Title              string                  `json:"title"`
        Summary            string                  `json:"summary"`
        ArcID              string                  `json:"arc_id,omitempty"`
        ParagraphsSnapshot []ParagraphSnapshotItem `json:"paragraphs_snapshot"`
        WordCount          int                     `json:"word_count"`
        ParagraphCount     int                     `json:"paragraph_count"`
        CreatedAt          time.Time               `json:"created_at"`
}

// ParagraphSnapshotItem is a single paragraph inside a checkpoint snapshot.
// It is a flattened representation of the Paragraph model's relevant fields.
type ParagraphSnapshotItem struct {
        ID        string `json:"id"`
        Content   string `json:"content"`
        Type      string `json:"type"`
        Order     int    `json:"order"`
        WordCount int    `json:"word_count"`
}

// CheckpointSummary is a lightweight representation for list endpoints.
// The paragraphs snapshot is excluded to keep list payloads small.
type CheckpointSummary struct {
        ID             string    `json:"id"`
        ChapterID      string    `json:"chapter_id"`
        Label          string    `json:"label"`
        Title          string    `json:"title"`
        WordCount      int       `json:"word_count"`
        ParagraphCount int       `json:"paragraph_count"`
        CreatedAt      time.Time `json:"created_at"`
}
