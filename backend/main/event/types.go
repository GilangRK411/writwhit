// Package event — types.go defines the canonical event types and the Event
// struct consumed by the in-process event bus. Events are dispatched by
// controller services (booklike, rating, bookmark, follower, …) and
// consumed by subscribers (event recorder → book_events table, aggregator →
// book_statistics counters).
//
// Each event carries enough context (BookID / ChapterID / UserID + metadata)
// for subscribers to update the appropriate aggregate without re-querying
// the source-of-truth table. Subscribers MUST be idempotent — the bus may
// redeliver under load (and the recorder is append-only by design).
//
// Phase 1 dispatches the four book-engagement events the user explicitly
// asked for (BookLiked / BookUnliked / BookRated / BookRatingDeleted /
// BookBookmarked / BookUnbookmarked) plus user follow. The remaining types
// (ChapterRead, ChapterUpvoted, BookCommentCreated, etc.) are declared here
// so the bus + recorder + aggregator are ready for Phase 2 wiring without
// another schema change.
package event

import "time"

// EventType is the canonical name of a domain event. Subscribers dispatch
// by type; recorders persist the type string into book_events.event_type.
type EventType string

const (
	BookLiked         EventType = "book.liked"
	BookUnliked       EventType = "book.unliked"
	BookRated         EventType = "book.rated"
	BookRatingDeleted EventType = "book.rating_deleted"
	BookBookmarked    EventType = "book.bookmarked"
	BookUnbookmarked  EventType = "book.unbookmarked"

	// --- User engagement ---
	UserFollowed   EventType = "user.followed"
	UserUnfollowed EventType = "user.unfollowed"

	// --- Book lifecycle ---
	BookPublished EventType = "book.published"
	BookUpdated   EventType = "book.updated"
	BookDeleted   EventType = "book.deleted"

	// --- Chapter engagement ---
	ChapterRead EventType = "chapter.read"
	ChapterCompleted     EventType = "chapter.completed"
	ChapterUpvoted       EventType = "chapter.upvoted"
	ChapterUpvoteRemoved EventType = "chapter.upvote_removed"

	// --- Comment events ---
	BookCommentCreated      EventType = "book.comment_created"
	BookCommentDeleted      EventType = "book.comment_deleted"
	ChapterCommentCreated   EventType = "chapter.comment_created"
	ChapterCommentDeleted   EventType = "chapter.comment_deleted"
	ParagraphCommentCreated EventType = "paragraph.comment_created"
	ParagraphCommentDeleted EventType = "paragraph.comment_deleted"
)

// Event is the canonical domain-event envelope dispatched through the bus.
// Subscribers receive this struct by pointer (so large Metadata maps are
// not copied); they MUST NOT mutate it.
type Event struct {
	Type         EventType      `json:"type"`
	BookID       string         `json:"book_id,omitempty"`
	ChapterID    string         `json:"chapter_id,omitempty"`
	UserID       string         `json:"user_id,omitempty"`
	TargetUserID string         `json:"target_user_id,omitempty"`
	Metadata     map[string]any `json:"metadata,omitempty"`
	Timestamp    time.Time      `json:"timestamp"`
	BotScore     float64        `json:"bot_score,omitempty"`
}

// BookScope reports whether the event carries a book context (BookID != "").
// Aggregator uses this to skip user-level events.
func (e *Event) BookScope() bool { return e != nil && e.BookID != "" }
