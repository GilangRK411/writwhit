// Package readingprogress — service.go owns the business logic for chapter
// read tracking. It is the single entry point that:
//
//  1. Receives a progress update (from chapter.Service.GetByID passive
//     tracking, OR from the explicit POST /chapters/:id/progress endpoint).
//  2. Resolves the chapter's book_id via ChapterBookResolver (decouples
//     this package from controller/chapter — keeps the dependency graph
//     acyclic).
//  3. Upserts reading_progress with MONOTONIC progress (repo.go's GREATEST
//     clause) so re-opening a chapter never decreases stored progress.
//  4. On first read (isFirst=true): increments unique_reader_count on both
//     book_statistics + chapter_statistics DIRECTLY (not via event bus —
//     see "why direct" note in handleChapterRead of the aggregator).
//  5. On first completion (isJustCompleted=true): dispatches chapter.completed
//     event exactly once per (user, chapter) pair.
//  6. Always dispatches chapter.read event (for recorder + aggregator's
//     total_chapter_reads counter + last_activity_at touch).
package readingprogress

import (
	"context"
	"time"

	"go.uber.org/zap"

	"github.com/writwhit/backend/main/event"
	"github.com/writwhit/backend/main/logger"
	"github.com/writwhit/backend/main/modules/bookstatistics"
	"github.com/writwhit/backend/main/modules/chapterstatistics"
)

// ChapterBookResolver returns the book_id of a given chapter. The wiring
// layer supplies a concrete implementation backed by chapter.Repository.FindByID
// (see router/adapters.go chapterBookIDResolverAdapter).
type ChapterBookResolver interface {
	ChapterBookID(ctx context.Context, chapterID string) (string, error)
}

// Service is the read-tracking business-logic layer. Construct once via
// NewService and inject into chapter.Service + the ChapterHandler.UpdateProgress
// handler.
type Service struct {
	repo         Repository
	bookStats    bookstatistics.Repository
	chapterStats chapterstatistics.Repository
	chapters     ChapterBookResolver
	publisher    *event.Publisher
	logger       *zap.Logger
}

// NewService builds a Service. All args except publisher may be nil-safe at
// the call site (a nil publisher means events are dropped; a nil bookStats /
// chapterStats means unique_reader_count is NOT incremented — useful in tests).
func NewService(
	repo Repository,
	bookStats bookstatistics.Repository,
	chapterStats chapterstatistics.Repository,
	chapters ChapterBookResolver,
	publisher *event.Publisher,
	log *zap.Logger,
) *Service {
	if log == nil {
		log = logger.L
	}
	return &Service{
		repo:         repo,
		bookStats:    bookStats,
		chapterStats: chapterStats,
		chapters:     chapters,
		publisher:    publisher,
		logger:       log,
	}
}

func (s *Service) UpdateProgress(ctx context.Context, userID, chapterID string, progress int) error {
	if s == nil || s.repo == nil || userID == "" || chapterID == "" {
		return nil
	}

	// 1. Resolve book_id. This is a single DB query (chapter.Repository.FindByID).
	bookID, err := s.chapters.ChapterBookID(ctx, chapterID)
	if err != nil {
		s.logger.Warn("readingprogress: resolve book_id failed",
			zap.String("chapter_id", chapterID),
			zap.Error(err))
		return err
	}
	if bookID == "" {
		s.logger.Warn("readingprogress: chapter has empty book_id; skipping",
			zap.String("chapter_id", chapterID))
		return nil
	}

	// 2. Upsert reading_progress with monotonic progress (GREATEST in SQL).
	now := time.Now().UTC()
	row, isFirst, isJustCompleted, err := s.repo.Upsert(ctx, userID, chapterID, bookID, progress, now)
	if err != nil {
		s.logger.Warn("readingprogress: upsert failed",
			zap.String("user_id", userID),
			zap.String("chapter_id", chapterID),
			zap.Int("progress", progress),
			zap.Error(err))
		return err
	}

	// 3. First read → increment unique_reader_count on both stats tables.
	if isFirst {
		if s.bookStats != nil {
			if err := s.bookStats.IncrementUniqueReader(ctx, bookID); err != nil {
				s.logger.Warn("readingprogress: book_statistics.unique_reader_count++ failed",
					zap.String("book_id", bookID),
					zap.Error(err))
			}
		}
		if s.chapterStats != nil {
			if err := s.chapterStats.IncrementUniqueReader(ctx, chapterID); err != nil {
				s.logger.Warn("readingprogress: chapter_statistics.unique_reader_count++ failed",
					zap.String("chapter_id", chapterID),
					zap.Error(err))
			}
		}
	}

	// 4. First completion → dispatch chapter.completed event exactly once.
	if isJustCompleted && s.publisher != nil {
		s.publisher.PublishChapterCompleted(ctx, userID, bookID, chapterID)
	}

	// 5. Always dispatch chapter.read (for recorder + aggregator).
	if s.publisher != nil {
		completed := row.CompletedAt != nil
		s.publisher.PublishChapterRead(ctx, userID, bookID, chapterID,
			row.Progress, completed, isFirst, isJustCompleted)
	}

	return nil
}

// DeleteAllForUser is the cleanup hook called by wrapDeleteAccount on user
// deletion. Best-effort — failures are logged at the caller site (via the
// X-Cleanup-Warning header), not here. We do not zero the corresponding
// unique_reader_count decrement on book_statistics / chapter_statistics
// because:
//  1. The user is gone; the "unique reader" semantic ("how many distinct
//     humans have read this") is debatable after account deletion. Keeping
//     the count preserves the historical reach of the book.
//  2. Re-computing the count from scratch would require a full table scan
//     per book, which is expensive on a large platform.
//  3. Phase 3's recompute endpoint can re-derive accurate counts on demand.
func (s *Service) DeleteAllForUser(ctx context.Context, userID string) error {
	if s == nil || s.repo == nil || userID == "" {
		return nil
	}
	return s.repo.DeleteAllForUser(ctx, userID)
}

// ListContinueReading returns the "continue reading" list for the given
// user: the most recent chapter being read per book, sorted by read_at DESC
// across books. Powers the GET /api/v1/users/me/continue-reading endpoint.
func (s *Service) ListContinueReading(ctx context.Context, userID string, limit int) ([]*ContinueReadingEntry, error) {
	if s == nil || s.repo == nil || userID == "" {
		return []*ContinueReadingEntry{}, nil
	}
	if limit <= 0 || limit > 50 {
		limit = 10
	}
	entries, err := s.repo.ListContinueReading(ctx, userID, limit)
	if err != nil {
		s.logger.Warn("readingprogress: list continue reading failed",
			zap.String("user_id", userID),
			zap.Error(err))
		return []*ContinueReadingEntry{}, err
	}
	if entries == nil {
		return []*ContinueReadingEntry{}, nil
	}
	return entries, nil
}
