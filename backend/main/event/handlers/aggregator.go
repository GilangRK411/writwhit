// Package handlers — aggregator.go is the typed subscriber that updates
// the book_statistics denormalised counters in response to engagement
// events. It is the SECOND consumer of every dispatch (the first being
// the recorder, which persists the raw event). The aggregator's job is
// to keep book_statistics in sync with the source-of-truth tables so the
// Phase 3 scorer + the BookResponse wire fields can read counts without
// re-scanning book_events.
//
// Idempotency: the aggregator is NOT idempotent by itself — calling it
// twice for the same event would double-count. The bus is at-most-once,
// so this is safe in practice. If we ever switch to at-least-once
// delivery (Redis Streams with consumer groups), the aggregator must
// deduplicate by event ID before adjusting counters.
//
// Bot de-weighting: events with BotScore > 0.7 are skipped (counter not
// adjusted). The recorder still persists them for analytics. This
// prevents bot farms from inflating popular scores — at the cost of
// under-counting legitimate traffic from aggressive caching proxies that
// might trip the bot detector. The threshold is conservative (0.7, not
// 0.5) for this reason.
package handlers

import (
        "context"

        "go.uber.org/zap"

        "github.com/writwhit/backend/main/modules/bookstatistics"
        "github.com/writwhit/backend/main/modules/chapterstatistics"
        "github.com/writwhit/backend/main/event"
        "github.com/writwhit/backend/main/logger"
)

// botScoreThreshold is the BotScore above which the aggregator skips
// counter adjustments. 0.7 = "likely bot" — keep the raw event for
// analytics but do not reward it with popularity weight.
const botScoreThreshold = 0.7

// Aggregator is the typed subscriber that updates book_statistics +
// chapter_statistics counters. Construct once via NewAggregator, register
// one subscription per event type via Register.
type Aggregator struct {
        stats       bookstatistics.Repository
        chapterStats chapterstatistics.Repository
        logger      *zap.Logger
}

// NewAggregator builds an Aggregator backed by the given repositories.
func NewAggregator(stats bookstatistics.Repository, chapterStats chapterstatistics.Repository) *Aggregator {
        return &Aggregator{stats: stats, chapterStats: chapterStats, logger: logger.L}
}

// RegisterAll wires the aggregator to the bus for every Phase 1 event
// type that has a counter to update. User-level events (user.followed)
// are NOT registered (no book_statistics to update — they have no book
// context). Phase 2 event types (chapter.read, chapter.upvoted, etc.)
// are registered here too so the aggregator is ready when dispatch
// wiring lands; the handler is a no-op for types whose metadata is
// incomplete (e.g. chapter.read without progress) until Phase 2.
func (a *Aggregator) RegisterAll(bus *event.Bus) *Aggregator {
        if a == nil || bus == nil {
                return a
        }
        bus.Subscribe(event.BookLiked, a.handleLike)
        bus.Subscribe(event.BookUnliked, a.handleUnlike)
        bus.Subscribe(event.BookRated, a.handleRated)
        bus.Subscribe(event.BookRatingDeleted, a.handleRatingDeleted)
        bus.Subscribe(event.BookBookmarked, a.handleBookmarked)
        bus.Subscribe(event.BookUnbookmarked, a.handleUnbookmarked)
        bus.Subscribe(event.BookPublished, a.handlePublished)
        bus.Subscribe(event.BookUpdated, a.handleUpdated)
        bus.Subscribe(event.BookDeleted, a.handleDeleted)
        bus.Subscribe(event.BookCommentCreated, a.handleCommentCreated)
        bus.Subscribe(event.BookCommentDeleted, a.handleCommentDeleted)
        bus.Subscribe(event.ChapterUpvoted, a.handleChapterUpvoted)
        bus.Subscribe(event.ChapterUpvoteRemoved, a.handleChapterUpvoteRemoved)
        bus.Subscribe(event.ChapterCommentCreated, a.handleChapterCommentCreated)
        bus.Subscribe(event.ChapterCommentDeleted, a.handleChapterCommentDeleted)
        bus.Subscribe(event.ChapterRead, a.handleChapterRead)
        return a
}

// --- Per-type handlers ---

// handleLike increments like_count + touches last_activity_at.
func (a *Aggregator) handleLike(ctx context.Context, e *event.Event) error {
        if !shouldCount(e) {
                return nil
        }
        if err := a.stats.IncrementLikeCount(ctx, e.BookID, 1); err != nil {
                return a.logErr("like_count++", e, err)
        }
        return a.stats.TouchLastActivity(ctx, e.BookID, e.Timestamp)
}

// handleUnlike decrements like_count.
func (a *Aggregator) handleUnlike(ctx context.Context, e *event.Event) error {
        if !shouldCount(e) {
                return nil
        }
        if err := a.stats.IncrementLikeCount(ctx, e.BookID, -1); err != nil {
                return a.logErr("like_count--", e, err)
        }
        return a.stats.TouchLastActivity(ctx, e.BookID, e.Timestamp)
}

// handleRated adjusts rating_count + rating_sum based on whether the
// event is a new rating (created=true) or a re-rate (created=false,
// prev_score carries the old score).
func (a *Aggregator) handleRated(ctx context.Context, e *event.Event) error {
        if !shouldCount(e) {
                return nil
        }
        created, _ := e.Metadata["created"].(bool)
        score, _ := e.Metadata["score"].(int)
        prevScore, _ := e.Metadata["prev_score"].(int)
        var countDelta, sumDelta int64
        if created {
                countDelta = 1
                sumDelta = int64(score)
        } else {
                countDelta = 0
                sumDelta = int64(score - prevScore)
        }
        if err := a.stats.AdjustRating(ctx, e.BookID, countDelta, sumDelta); err != nil {
                return a.logErr("adjust rating", e, err)
        }
        return a.stats.TouchLastActivity(ctx, e.BookID, e.Timestamp)
}

// handleRatingDeleted decrements rating_count + subtracts the score
// from rating_sum.
func (a *Aggregator) handleRatingDeleted(ctx context.Context, e *event.Event) error {
        if !shouldCount(e) {
                return nil
        }
        score, _ := e.Metadata["score"].(int)
        if err := a.stats.AdjustRating(ctx, e.BookID, -1, -int64(score)); err != nil {
                return a.logErr("adjust rating (delete)", e, err)
        }
        return a.stats.TouchLastActivity(ctx, e.BookID, e.Timestamp)
}

// handleBookmarked increments bookmark_count.
func (a *Aggregator) handleBookmarked(ctx context.Context, e *event.Event) error {
        if !shouldCount(e) {
                return nil
        }
        if err := a.stats.IncrementBookmarkCount(ctx, e.BookID, 1); err != nil {
                return a.logErr("bookmark_count++", e, err)
        }
        return a.stats.TouchLastActivity(ctx, e.BookID, e.Timestamp)
}

// handleUnbookmarked decrements bookmark_count.
func (a *Aggregator) handleUnbookmarked(ctx context.Context, e *event.Event) error {
        if !shouldCount(e) {
                return nil
        }
        if err := a.stats.IncrementBookmarkCount(ctx, e.BookID, -1); err != nil {
                return a.logErr("bookmark_count--", e, err)
        }
        return a.stats.TouchLastActivity(ctx, e.BookID, e.Timestamp)
}

// handlePublished ensures the statistics row exists + touches last_activity_at.
func (a *Aggregator) handlePublished(ctx context.Context, e *event.Event) error {
        if !shouldCount(e) {
                return nil
        }
        if _, err := a.stats.EnsureRow(ctx, e.BookID); err != nil {
                return a.logErr("ensure row (published)", e, err)
        }
        return a.stats.TouchLastActivity(ctx, e.BookID, e.Timestamp)
}

// handleUpdated touches last_activity_at.
func (a *Aggregator) handleUpdated(ctx context.Context, e *event.Event) error {
        if !shouldCount(e) {
                return nil
        }
        return a.stats.TouchLastActivity(ctx, e.BookID, e.Timestamp)
}

// handleDeleted removes the statistics row (cascade cleanup).
func (a *Aggregator) handleDeleted(ctx context.Context, e *event.Event) error {
        if !e.BookScope() {
                return nil
        }
        if err := a.stats.Delete(ctx, e.BookID); err != nil {
                return a.logErr("delete row", e, err)
        }
        return nil
}

// handleCommentCreated increments comment_count.
func (a *Aggregator) handleCommentCreated(ctx context.Context, e *event.Event) error {
        if !shouldCount(e) {
                return nil
        }
        if err := a.stats.IncrementCommentCount(ctx, e.BookID, 1); err != nil {
                return a.logErr("comment_count++", e, err)
        }
        return a.stats.TouchLastActivity(ctx, e.BookID, e.Timestamp)
}

// handleCommentDeleted decrements comment_count.
func (a *Aggregator) handleCommentDeleted(ctx context.Context, e *event.Event) error {
        if !shouldCount(e) {
                return nil
        }
        if err := a.stats.IncrementCommentCount(ctx, e.BookID, -1); err != nil {
                return a.logErr("comment_count--", e, err)
        }
        return a.stats.TouchLastActivity(ctx, e.BookID, e.Timestamp)
}

// handleChapterUpvoted increments upvote_count on chapter_statistics for
// the chapter that received the upvote.
func (a *Aggregator) handleChapterUpvoted(ctx context.Context, e *event.Event) error {
        if !shouldCount(e) {
                return nil
        }
        if err := a.adjustChapterStat(ctx, e.ChapterID, func(s chapterstatistics.Repository) error {
                return s.IncrementUpvoteCount(ctx, e.ChapterID, 1)
        }); err != nil {
                return a.logErr("chapter_statistics.upvote_count++", e, err)
        }
        return a.stats.TouchLastActivity(ctx, e.BookID, e.Timestamp)
}

// handleChapterUpvoteRemoved decrements upvote_count on chapter_statistics.
func (a *Aggregator) handleChapterUpvoteRemoved(ctx context.Context, e *event.Event) error {
        if !shouldCount(e) {
                return nil
        }
        if err := a.adjustChapterStat(ctx, e.ChapterID, func(s chapterstatistics.Repository) error {
                return s.IncrementUpvoteCount(ctx, e.ChapterID, -1)
        }); err != nil {
                return a.logErr("chapter_statistics.upvote_count--", e, err)
        }
        return a.stats.TouchLastActivity(ctx, e.BookID, e.Timestamp)
}

// handleChapterCommentCreated increments comment_count on chapter_statistics.
func (a *Aggregator) handleChapterCommentCreated(ctx context.Context, e *event.Event) error {
        if !shouldCount(e) {
                return nil
        }
        if err := a.adjustChapterStat(ctx, e.ChapterID, func(s chapterstatistics.Repository) error {
                return s.IncrementCommentCount(ctx, e.ChapterID, 1)
        }); err != nil {
                return a.logErr("chapter_statistics.comment_count++", e, err)
        }
        return a.stats.TouchLastActivity(ctx, e.BookID, e.Timestamp)
}

// handleChapterCommentDeleted decrements comment_count on chapter_statistics.
func (a *Aggregator) handleChapterCommentDeleted(ctx context.Context, e *event.Event) error {
        if !shouldCount(e) {
                return nil
        }
        if err := a.adjustChapterStat(ctx, e.ChapterID, func(s chapterstatistics.Repository) error {
                return s.IncrementCommentCount(ctx, e.ChapterID, -1)
        }); err != nil {
                return a.logErr("chapter_statistics.comment_count--", e, err)
        }
        return a.stats.TouchLastActivity(ctx, e.BookID, e.Timestamp)
}

// handleChapterRead increments total_chapter_reads on chapter_statistics for
// the chapter that was read. Unique-reader detection (incrementing
// unique_reader_count only when a (chapter, user) pair is seen for the first
// time) requires the reading_progress table and remains a Phase 2 task.
func (a *Aggregator) handleChapterRead(ctx context.Context, e *event.Event) error {
        if !shouldCount(e) {
                return nil
        }
        if err := a.adjustChapterStat(ctx, e.ChapterID, func(s chapterstatistics.Repository) error {
                if err := s.IncrementTotalChapterReads(ctx, e.ChapterID, 1); err != nil {
                        return err
                }
                return s.TouchLastActivity(ctx, e.ChapterID, e.Timestamp)
        }); err != nil {
                return a.logErr("chapter_statistics.total_chapter_reads++", e, err)
        }
        return a.stats.TouchLastActivity(ctx, e.BookID, e.Timestamp)
}

// --- Helpers ---

// shouldCount reports whether the event should adjust counters. Events
// without a book context (user.followed) and events from suspected bots
// (BotScore > threshold) are skipped.
func shouldCount(e *event.Event) bool {
        if e == nil || !e.BookScope() {
                return false
        }
        return e.BotScore <= botScoreThreshold
}

// adjustChapterStat ensures a chapter_statistics row exists for chapterID
// (creating one lazily on first engagement) and then runs fn against the repository.
func (a *Aggregator) adjustChapterStat(ctx context.Context, chapterID string, fn func(s chapterstatistics.Repository) error) error {
        if a == nil || a.chapterStats == nil || chapterID == "" {
                return nil
        }
        if _, err := a.chapterStats.EnsureRow(ctx, chapterID); err != nil {
                return err
        }
        return fn(a.chapterStats)
}

// logErr is a nil-safe helper that logs the aggregation failure and
// returns the original error so the bus logs it too (with the event type
// context). We do NOT swallow — the bus logs at warn, the aggregator
// logs at warn with the specific counter that failed.
func (a *Aggregator) logErr(op string, e *event.Event, err error) error {
        if a == nil || a.logger == nil || err == nil {
                return err
        }
        a.logger.Warn("event aggregator: counter update failed",
                zap.String("op", op),
                zap.String("type", string(e.Type)),
                zap.String("book_id", e.BookID),
                zap.Error(err))
        return err
}

// Compile-time guard: Aggregator satisfies the event.Subscriber signature
// for every handler method. If a method's signature drifts, this fails to
// compile.
var (
        _ event.Subscriber = (*Aggregator)(nil).handleLike
        _ event.Subscriber = (*Aggregator)(nil).handleUnlike
        _ event.Subscriber = (*Aggregator)(nil).handleRated
        _ event.Subscriber = (*Aggregator)(nil).handleRatingDeleted
        _ event.Subscriber = (*Aggregator)(nil).handleBookmarked
        _ event.Subscriber = (*Aggregator)(nil).handleUnbookmarked
        _ event.Subscriber = (*Aggregator)(nil).handlePublished
        _ event.Subscriber = (*Aggregator)(nil).handleUpdated
        _ event.Subscriber = (*Aggregator)(nil).handleDeleted
        _ event.Subscriber = (*Aggregator)(nil).handleCommentCreated
        _ event.Subscriber = (*Aggregator)(nil).handleCommentDeleted
        _ event.Subscriber = (*Aggregator)(nil).handleChapterUpvoted
        _ event.Subscriber = (*Aggregator)(nil).handleChapterUpvoteRemoved
        _ event.Subscriber = (*Aggregator)(nil).handleChapterCommentCreated
        _ event.Subscriber = (*Aggregator)(nil).handleChapterCommentDeleted
        _ event.Subscriber = (*Aggregator)(nil).handleChapterRead
)