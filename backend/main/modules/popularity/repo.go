// Package popularity — repo.go implements the repository pattern for the
// book_popularity_snapshots table. The Repository interface decouples the
// scorer + service from gorm; gormRepository is the production implementation.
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

// Repository is the persistence contract for book_popularity_snapshots.
type Repository interface {
	// UpsertBatch inserts or updates a batch of snapshots for a single window.
	// The batch is committed in a single transaction so a partial failure does
	// not leave the table in a half-updated state (which would cause ranking
	// flicker on the read side).
	UpsertBatch(ctx context.Context, snapshots []*BookPopularitySnapshot) error

	// ListByWindow returns snapshots for the given window, ordered by score
	// DESC, with pagination. The `window` filter + the score-order index
	// (idx_pop_window_score) make this an O(limit) index scan.
	ListByWindow(ctx context.Context, window string, weightVersion int, limit, offset int) ([]*BookPopularitySnapshot, error)

	// GetByBook returns the snapshot for (bookID, window). Returns
	// utils.ErrNotFound when no snapshot exists (book has no engagement yet).
	GetByBook(ctx context.Context, bookID, window string) (*BookPopularitySnapshot, error)

	// DeleteStale removes snapshot rows for books whose book_id is NOT in the
	// keepSet AND whose computed_at is older than cutoff. Used by the scorer
	// for housekeeping — books that go inactive (no engagement in 2× window)
	// have their snapshots pruned so the table doesn't grow unbounded.
	DeleteStale(ctx context.Context, window string, keepSet []string, cutoff time.Time) (int64, error)
}

// gormRepository is the production Repository backed by gorm.
type gormRepository struct {
	db *gorm.DB
}

// NewRepository builds a gormRepository. db may be nil, in which case the
// package-level singleton database.GetDB() is used.
func NewRepository(db *gorm.DB) Repository {
	if db == nil {
		db = database.GetDB()
	}
	return &gormRepository{db: db}
}

// upsertColumns lists the columns overwritten on ON CONFLICT. Everything
// except the conflict keys (book_id, window) and the auto-managed id /
// created_at. updated_at is set by gorm's auto-update-timestamp behaviour.
var upsertColumns = []string{
	"score", "component_likes", "component_follows", "component_reads",
	"component_through", "component_rating", "component_velocity",
	"events_count", "weight_version", "computed_at", "updated_at",
}

// UpsertBatch inserts or updates a batch of snapshots atomically.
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
				Columns: []clause.Column{
					{Name: "book_id"},
					{Name: "window"},
				},
				DoUpdates: clause.AssignmentColumns(upsertColumns),
			}).Create(&chunk).Error; err != nil {
				return err
			}
		}
		return nil
	})
}

// ListByWindow returns snapshots ordered by score DESC.
func (r *gormRepository) ListByWindow(ctx context.Context, window string, weightVersion int, limit, offset int) ([]*BookPopularitySnapshot, error) {
	if limit <= 0 || limit > 200 {
		limit = 20
	}
	q := r.db.WithContext(ctx).Where("window = ?", window)
	if weightVersion > 0 {
		q = q.Where("weight_version = ?", weightVersion)
	}
	var rows []*BookPopularitySnapshot
	if err := q.Order("score DESC").
		Limit(limit).
		Offset(offset).
		Find(&rows).Error; err != nil {
		return nil, err
	}
	return rows, nil
}

// GetByBook returns the snapshot for (bookID, window).
func (r *gormRepository) GetByBook(ctx context.Context, bookID, window string) (*BookPopularitySnapshot, error) {
	var s BookPopularitySnapshot
	if err := r.db.WithContext(ctx).
		Where("book_id = ? AND window = ?", bookID, window).
		First(&s).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, utils.ErrNotFound
		}
		return nil, err
	}
	return &s, nil
}

// DeleteStale removes snapshots for books not in keepSet with old computed_at.
func (r *gormRepository) DeleteStale(ctx context.Context, window string, keepSet []string, cutoff time.Time) (int64, error) {
	q := r.db.WithContext(ctx).
		Model(&BookPopularitySnapshot{}).
		Where("window = ?", window).
		Where("computed_at < ?", cutoff)
	if len(keepSet) > 0 {
		q = q.Where("book_id NOT IN ?", keepSet)
	}
	res := q.Delete(&BookPopularitySnapshot{})
	return res.RowsAffected, res.Error
}
