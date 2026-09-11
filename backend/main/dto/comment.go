// Package dto — comment.go defines the wire-format DTOs for the three
// comment domains: book comments, chapter comments, and paragraph
// comments.
//
// Phase 1 introduced a UserSummary (display_name + avatar_url) on every
// comment response so the frontend can render the commenter's avatar +
// name without a second round-trip per comment. The user_id field is
// retained for clients that want to fetch the full profile (e.g. to
// follow the commenter); the display_name duplicates what the frontend
// already has so the basic render is one-shot.
package dto

import "time"

// --- Book comments ---

// BookCommentResponse is the canonical representation returned by
// GET /books/:id/comments and GET /books/:id/comments/:commentId/replies.
type BookCommentResponse struct {
	ID        string      `json:"id"`
	BookID    string      `json:"book_id"`
	ParentID  *string     `json:"parent_id,omitempty"`
	Depth     int         `json:"depth"`
	UserID    string      `json:"user_id"`
	User      UserSummary `json:"user"`
	Content   string      `json:"content"`
	LikeCount int         `json:"like_count"`
	CreatedAt time.Time   `json:"created_at"`
	UpdatedAt time.Time   `json:"updated_at"`
}

// CreateBookCommentRequest is the body of POST /books/:id/comments.
type CreateBookCommentRequest struct {
	Content  string  `json:"content"   binding:"required,min=1,max=5000"`
	ParentID *string `json:"parent_id,omitempty"`
}

// --- Chapter comments ---

// ChapterCommentResponse is the canonical representation returned by
// GET /chapters/:id/comments and GET /chapters/:id/comments/:commentId/replies.
type ChapterCommentResponse struct {
	ID        string      `json:"id"`
	ChapterID string      `json:"chapter_id"`
	ParentID  *string     `json:"parent_id,omitempty"`
	UserID    string      `json:"user_id"`
	User      UserSummary `json:"user"`
	Content   string      `json:"content"`
	LikeCount int         `json:"like_count"`
	CreatedAt time.Time   `json:"created_at"`
	UpdatedAt time.Time   `json:"updated_at"`
}

// CreateChapterCommentRequest is the body of POST /chapters/:id/comments.
type CreateChapterCommentRequest struct {
	Content  string  `json:"content"   binding:"required,min=1,max=5000"`
	ParentID *string `json:"parent_id,omitempty"`
}

// --- Paragraph comments ---

// ParagraphCommentResponse is the canonical representation returned by
// GET /paragraphs/:id/comments and
// GET /paragraphs/:id/comments/:commentId/replies.
type ParagraphCommentResponse struct {
	ID          string      `json:"id"`
	ParagraphID string      `json:"paragraph_id"`
	ParentID    *string     `json:"parent_id,omitempty"`
	UserID      string      `json:"user_id"`
	User        UserSummary `json:"user"`
	Content     string      `json:"content"`
	LikeCount   int         `json:"like_count"`
	CreatedAt   time.Time   `json:"created_at"`
	UpdatedAt   time.Time   `json:"updated_at"`
}

// CreateParagraphCommentRequest is the body of POST /paragraphs/:id/comments.
type CreateParagraphCommentRequest struct {
	Content  string  `json:"content"   binding:"required,min=1,max=5000"`
	ParentID *string `json:"parent_id,omitempty"`
}
