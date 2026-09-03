// Package handlers — recorder.go is the wildcard subscriber that persists
// every dispatched event into the book_events append-only table. It is the
// raw source-of-truth that the Phase 3 scorer will scan to compute popular-
// score snapshots over time windows.
//
// The recorder is idempotent ONLY by event.ID (UUID per row). It does not
// deduplicate by (type, book_id, user_id, timestamp) — the bus is at-most-
// once, so a single dispatch produces at most one row. A bus redelivery
// (which does not happen in the current implementation) would produce a
// second row with a different ID; downstream consumers must tolerate this.
//
// Insertion failures are logged and swallowed — a missing event row does
// not break the request that dispatched the event (the source-of-truth
// tables like book_likes are already committed by the time the event is
// dispatched). The aggregator runs independently and will still update
// the book_statistics counters from the same event payload.
package handlers

import (
	"context"
	"encoding/json"

	"go.uber.org/zap"
	"gorm.io/gorm"

	"github.com/writwhit/backend/main/database"
	"github.com/writwhit/backend/main/event"
	"github.com/writwhit/backend/main/logger"
)

// Recorder is the wildcard event subscriber that inserts each event into
// the book_events table. Construct once via NewRecorder, register via
// bus.SubscribeAll(NewRecorder(db).Handle).
type Recorder struct {
	db     *gorm.DB
	logger *zap.Logger
}

// NewRecorder builds a Recorder backed by db. db may be nil, in which case
// the recorder falls back to the package-level database.GetDB() at dispatch
// time (so the recorder works even when constructed before
// database.Connect has run, e.g. in tests).
func NewRecorder(db *gorm.DB) *Recorder {
	return &Recorder{db: db, logger: logger.L}
}

// Handle is the Subscriber callback. It encodes the event's metadata to
// JSON, builds a BookEvent row, and INSERTs it. Timestamp is backfilled
// from the Event.Timestamp so the row reflects the dispatch time (not the
// DB insert time, which may differ by the worker-pool queue depth).
func (r *Recorder) Handle(ctx context.Context, e *event.Event) error {
	if e == nil {
		return nil
	}
	db := r.db
	if db == nil {
		db = database.GetDB()
	}

	row := &event.BookEvent{
		Type:         string(e.Type),
		BookID:       e.BookID,
		ChapterID:    e.ChapterID,
		UserID:       e.UserID,
		TargetUserID: e.TargetUserID,
		BotScore:     e.BotScore,
		CreatedAt:    e.Timestamp,
	}
	if len(e.Metadata) > 0 {
		if buf, err := json.Marshal(e.Metadata); err == nil {
			row.Metadata = buf
		} else if r.logger != nil {
			r.logger.Warn("event recorder: marshal metadata failed",
				zap.Error(err),
				zap.String("type", string(e.Type)))
		}
	}

	if err := db.WithContext(ctx).Create(row).Error; err != nil {
		if r.logger != nil {
			r.logger.Warn("event recorder: insert failed",
				zap.Error(err),
				zap.String("type", string(e.Type)),
				zap.String("book_id", e.BookID))
		}
		return err
	}
	return nil
}
