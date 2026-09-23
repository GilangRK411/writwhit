// Package popularity — repo.go: persistence for book_popularity_snapshots.
//
// Write side (scorer): UpsertBatch (atomic ON CONFLICT upsert), DeleteStale.
// Read side (service): ListByWindow (paginated, by SortMode), GetByBook.
package popularity

import (
	"context"
	"errors"
	"time"

	"github.com/writwhit/backend/main/database"
	"github.com/writwhit/backend/main/utils"
	"gorm.io/gorm"
	"gorm.io/gorm/clause"
)

// SortMode selects which column / expression the snapshot list is ordered by.
// Each mode maps to an endpoint: popular/score, hot, rising, top-rated, discussed, finished.
type SortMode string

const (
	SortByScore     SortMode = "score"
	SortByHot       SortMode = "hot"
	SortByRising    SortMode = "rising"
	SortByTopRated  SortMode = "top_rated"
	SortByDiscussed SortMode = "discussed"
	SortByFinished  SortMode = "finished"
)

// sortExpression maps SortMode → SQL ORDER BY expression.
// Hot blends velocity (×2.0) with reads to surface established + active books.
// Rising uses velocity alone to surface fast-climbing new books without volume bias.
var sortExpression = map[SortMode]string{
	SortByScore:     "score DESC",
	SortByHot:       "(component_velocity * 2.0 + component_reads) DESC",
	SortByRising:    "component_velocity DESC",
	SortByTopRated:  "component_rating DESC",
	SortByDiscussed: "component_discussion DESC",
	SortByFinished:  "component_through DESC",
}

// defaultWindowFor returns the default window for a sort mode when the caller
// doesn't specify one. Real-time-ish modes (hot, rising) use 7d for recent
// activity. Stable verdicts (top-rated, finished) use "all" so they reflect
// the book's full lifetime, not just a recent window.
func defaultWindowFor(sort SortMode) string {
	switch sort {
	case SortByHot, SortByRising, SortByDiscussed:
		return Window7d
	case SortByTopRated, SortByFinished:
		return WindowAll
	default:
		return Window7d
	}
}

// minEventsThreshold gates low-confidence books from sort modes where a tiny
// event count would produce misleading top entries (e.g. a book with 1 comment
// shouldn't dominate /books/discussed). 0 = no threshold.
var minEventsThreshold = map[SortMode]int{
	SortByRising:    5,
	SortByHot:       10,
	SortByDiscussed: 3,
}

// Repository is the persistence contract.
type Repository interface {
	UpsertBatch(ctx context.Context, snapshots []*BookPopularitySnapshot) error
	ListByWindow(ctx context.Context, window string, weightVersion int, sort SortMode, limit, offset int) ([]*BookPopularitySnapshot, error)
	GetByBook(ctx context.Context, bookID, window string) (*BookPopularitySnapshot, error)
	DeleteStale(ctx context.Context, window string, keepSet []string, cutoff time.Time) (int64, error)
}

type gormRepository struct {
	db *gorm.DB
}

func NewRepository(db *gorm.DB) Repository {
	if db == nil {
		db = database.GetDB()
	}
	return &gormRepository{db: db}
}

// upsertColumns lists columns overwritten on ON CONFLICT.
// Must be kept in sync with the model fields.
var upsertColumns = []string{
	"score", "component_likes", "component_follows", "component_reads",
	"component_through", "component_rating", "component_discussion", "component_velocity",
	"events_count", "weight_version", "computed_at", "updated_at",
}

// UpsertBatch inserts or updates snapshots atomically in chunks of 500.
// Chunking keeps PostgreSQL's parameter limit (65535) under budget while the
// outer transaction guarantees atomicity (no half-updated rankings).
func (r *gormRepository) UpsertBatch(ctx context.Context, snapshots []*BookPopularitySnapshot) error {
	if len(snapshots) == 0 {
		return nil
	}
	const chunkSize = 500

	return r.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		for i := 0; i < len(snapshots); i += chunkSize {
			end := i + chunkSize
			if end > len(snapshots) {
				end = len(snapshots)
			}
			chunk := snapshots[i:end]
			if err := tx.Clauses(clause.OnConflict{
				Columns:   []clause.Column{{Name: "book_id"}, {Name: "window"}},
				DoUpdates: clause.AssignmentColumns(upsertColumns),
			}).Create(&chunk).Error; err != nil {
				return err
			}
		}
		return nil
	})
}

// ListByWindow returns snapshots for the given window + sort mode.
// weightVersion filter excludes stale snapshots from old weight tables.
// minEventsThreshold (if set for the sort mode) filters low-confidence books.
func (r *gormRepository) ListByWindow(ctx context.Context, window string, weightVersion int, sort SortMode, limit, offset int) ([]*BookPopularitySnapshot, error) {
	if limit <= 0 || limit > 200 {
		limit = 20
	}
	expr := sortExpression[sort]
	if expr == "" {
		expr = sortExpression[SortByScore]
	}
	q := r.db.WithContext(ctx).Where(`"window" = ?`, window)
	if weightVersion > 0 {
		q = q.Where("weight_version = ?", weightVersion)
	}
	if min, ok := minEventsThreshold[sort]; ok && min > 0 {
		q = q.Where("events_count >= ?", min)
	}
	var rows []*BookPopularitySnapshot
	if err := q.Order(expr).Limit(limit).Offset(offset).Find(&rows).Error; err != nil {
		return nil, err
	}
	return rows, nil
}

func (r *gormRepository) GetByBook(ctx context.Context, bookID, window string) (*BookPopularitySnapshot, error) {
	var s BookPopularitySnapshot
	if err := r.db.WithContext(ctx).
		Where(`book_id = ? AND "window" = ?`, bookID, window).
		First(&s).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, utils.ErrNotFound
		}
		return nil, err
	}
	return &s, nil
}

func (r *gormRepository) DeleteStale(ctx context.Context, window string, keepSet []string, cutoff time.Time) (int64, error) {
	q := r.db.WithContext(ctx).
		Model(&BookPopularitySnapshot{}).
		Where(`"window" = ?`, window).
		Where("computed_at < ?", cutoff)
	if len(keepSet) > 0 {
		q = q.Where("book_id NOT IN ?", keepSet)
	}
	res := q.Delete(&BookPopularitySnapshot{})
	return res.RowsAffected, res.Error
}