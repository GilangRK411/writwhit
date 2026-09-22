// Package event — publisher.go is the ergonomic dispatch helper consumed by
// controller services. Services hold a *Publisher (optional — nil means
// "events disabled", e.g. in unit tests) and call the typed methods
// (PublishBookLiked, PublishBookRated, …) which construct the Event and
// forward it to the underlying Bus.
//
// The Publisher also stamps BotScore onto every event from the optional
// risk-scorer callback (set via WithBotScorer), so subscribers downstream
// can de-weight events produced by suspicious clients.
package event

import (
	"context"
	"time"
)

// BotScorer returns the risk score [0,1] for the current request context.
// 0 = clean, 1 = bot. The wiring layer supplies a concrete implementation
// that reads from the gin context (set by the anti-bot middleware). When
// nil, BotScore defaults to 0 (clean).
type BotScorer func(ctx context.Context) float64

// Publisher is the dispatch helper. Construct once via NewPublisher and
// inject into services that need to emit events. All methods are nil-safe:
// a nil *Publisher is a no-op (so services can omit the field in tests).
type Publisher struct {
	bus       *Bus
	botScorer BotScorer
}

// NewPublisher builds a Publisher backed by bus. bus may be nil — in that
// case the returned Publisher is a no-op (all Publish* methods return
// immediately without dispatching).
func NewPublisher(bus *Bus) *Publisher {
	return &Publisher{bus: bus}
}

// WithBotScorer wires a risk-scorer callback so every published event
// carries a BotScore. Returns the publisher for chaining.
func (p *Publisher) WithBotScorer(f BotScorer) *Publisher {
	if p != nil {
		p.botScorer = f
	}
	return p
}

// Publish forwards an arbitrary event to the bus. Nil-safe (no-op when the
// publisher or its bus is nil). Timestamp is stamped when zero.
func (p *Publisher) Publish(ctx context.Context, e *Event) {
	if p == nil || p.bus == nil || e == nil {
		return
	}
	if e.Timestamp.IsZero() {
		e.Timestamp = time.Now().UTC()
	}
	if p.botScorer != nil && e.BotScore == 0 {
		e.BotScore = p.botScorer(ctx)
	}
	p.bus.Publish(ctx, e)
}

// --- Typed helpers for Phase 1 dispatch ---

// PublishBookLiked dispatches a book.liked event. Aggregator increments
// like_count + last_activity_at.
func (p *Publisher) PublishBookLiked(ctx context.Context, userID, bookID string) {
	p.Publish(ctx, &Event{
		Type:     BookLiked,
		BookID:   bookID,
		UserID:   userID,
		Metadata: map[string]any{"value": 1},
	})
}

// PublishBookUnliked dispatches a book.unliked event.
func (p *Publisher) PublishBookUnliked(ctx context.Context, userID, bookID string) {
	p.Publish(ctx, &Event{
		Type:     BookUnliked,
		BookID:   bookID,
		UserID:   userID,
		Metadata: map[string]any{"value": -1},
	})
}

// PublishBookRated dispatches a book.rated event. created is true when a
// new rating row was inserted; prevScore is the previous score on re-rate
// (0 on insert).
func (p *Publisher) PublishBookRated(ctx context.Context, userID, bookID string, score int, created bool, prevScore int) {
	p.Publish(ctx, &Event{
		Type:   BookRated,
		BookID: bookID,
		UserID: userID,
		Metadata: map[string]any{
			"score":      score,
			"created":    created,
			"prev_score": prevScore,
		},
	})
}

// PublishBookRatingDeleted dispatches a book.rating_deleted event. score
// is the rating that was removed (so the aggregator can subtract it from
// rating_sum).
func (p *Publisher) PublishBookRatingDeleted(ctx context.Context, userID, bookID string, score int) {
	p.Publish(ctx, &Event{
		Type:     BookRatingDeleted,
		BookID:   bookID,
		UserID:   userID,
		Metadata: map[string]any{"score": score},
	})
}

// PublishBookBookmarked dispatches a book.bookmarked event.
func (p *Publisher) PublishBookBookmarked(ctx context.Context, userID, bookID, folderID string) {
	p.Publish(ctx, &Event{
		Type:     BookBookmarked,
		BookID:   bookID,
		UserID:   userID,
		Metadata: map[string]any{"folder_id": folderID},
	})
}

// PublishBookUnbookmarked dispatches a book.unbookmarked event.
func (p *Publisher) PublishBookUnbookmarked(ctx context.Context, userID, bookID string) {
	p.Publish(ctx, &Event{
		Type:   BookUnbookmarked,
		BookID: bookID,
		UserID: userID,
	})
}

// PublishUserFollowed dispatches a user.followed event. followerID follows
// targetUserID. BookID is empty (this is a user-level event); the recorder
// persists it for analytics, the aggregator ignores it.
func (p *Publisher) PublishUserFollowed(ctx context.Context, followerID, targetUserID string) {
	p.Publish(ctx, &Event{
		Type:         UserFollowed,
		UserID:       followerID,
		TargetUserID: targetUserID,
	})
}

// PublishUserUnfollowed dispatches a user.unfollowed event.
func (p *Publisher) PublishUserUnfollowed(ctx context.Context, followerID, targetUserID string) {
	p.Publish(ctx, &Event{
		Type:         UserUnfollowed,
		UserID:       followerID,
		TargetUserID: targetUserID,
	})
}

// PublishBookPublished dispatches a book.published event.
func (p *Publisher) PublishBookPublished(ctx context.Context, bookID, userID string) {
	p.Publish(ctx, &Event{
		Type:   BookPublished,
		BookID: bookID,
		UserID: userID,
	})
}

// PublishBookUpdated dispatches a book.updated event.
func (p *Publisher) PublishBookUpdated(ctx context.Context, bookID, userID string) {
	p.Publish(ctx, &Event{
		Type:   BookUpdated,
		BookID: bookID,
		UserID: userID,
	})
}

// PublishBookDeleted dispatches a book.deleted event.
func (p *Publisher) PublishBookDeleted(ctx context.Context, bookID, userID string) {
	p.Publish(ctx, &Event{
		Type:   BookDeleted,
		BookID: bookID,
		UserID: userID,
	})
}

// --- Phase 2 helpers: chapter read tracking ---

// PublishChapterRead dispatches a chapter.read event. Called by
// readingprogress.Service.UpdateProgress on every progress update (including
// the passive progress=0 fired when a user opens a chapter for the first
// time in a session).
func (p *Publisher) PublishChapterRead(ctx context.Context, userID, bookID, chapterID string, progress int, completed, isFirstRead, justCompleted bool) {
	p.Publish(ctx, &Event{
		Type:      ChapterRead,
		BookID:    bookID,
		ChapterID: chapterID,
		UserID:    userID,
		Metadata: map[string]any{
			"progress":       progress,
			"completed":      completed,
			"is_first_read":  isFirstRead,
			"just_completed": justCompleted,
		},
	})
}

// PublishChapterCompleted dispatches a chapter.completed event. Fired exactly
// once per (user, chapter) pair — the first time reading_progress.completed_at
// flips from NULL to a timestamp.
func (p *Publisher) PublishChapterCompleted(ctx context.Context, userID, bookID, chapterID string) {
	p.Publish(ctx, &Event{
		Type:      ChapterCompleted,
		BookID:    bookID,
		ChapterID: chapterID,
		UserID:    userID,
	})
}
