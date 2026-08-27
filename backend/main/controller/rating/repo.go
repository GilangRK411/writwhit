// Package rating — repo.go implements the Repository interface over GORM.
// Ratings use a composite unique index on (user_id, book_id) so each user
// rates each book at most once. Re-rating updates the existing row.
package rating

import (
        "context"
        "errors"
        "strings"

        "github.com/writwhit/backend/main/database"
        "github.com/writwhit/backend/main/utils"
        "gorm.io/gorm"
)

// Repository is the persistence contract for the Rating aggregate.
type Repository interface {
        // Upsert inserts a rating or updates the score when the (user, book) pair
        // already exists. Returns true when a new rating was created, false when
        // an existing rating was updated, and the previous score (0 on insert).
        Upsert(ctx context.Context, r *Rating) (created bool, prevScore int, err error)
        // FindByUserAndBook loads the rating from userID on bookID. Returns
        // utils.ErrNotFound when the user hasn't rated the book.
        FindByUserAndBook(ctx context.Context, userID, bookID string) (*Rating, error)
        // StatsByBook returns (count, sum) for the given book. count=0 means no
        // ratings exist yet.
        StatsByBook(ctx context.Context, bookID string) (count int64, sum int64, err error)
        // DeleteByUserAndBook removes a rating. Idempotent — returns false when
        // no rating existed. Returns the previous score on successful delete.
        DeleteByUserAndBook(ctx context.Context, userID, bookID string) (existed bool, prevScore int, err error)
        // DeleteAllForUser removes every rating by userID (used on account
        // deletion). Returns the list of (bookID, score) pairs affected so the
        // caller can adjust the denormalized sums.
        DeleteAllForUser(ctx context.Context, userID string) ([]BookScore, error)
        // DeleteAllForBook removes every rating on bookID (used when a book is
        // deleted).
        DeleteAllForBook(ctx context.Context, bookID string) error
}

// BookScore pairs a bookID with a score — used by DeleteAllForUser to let
// the caller adjust the denormalized rating_sum on each affected book.
type BookScore struct {
        BookID string
        Score  int
}

// gormRepository implements Repository over *gorm.DB.
type gormRepository struct {
        db *gorm.DB
}

// NewRepository builds a Repository. db may be nil — it falls back to
// database.GetDB().
func NewRepository(db *gorm.DB) Repository {
        if db == nil {
                db = database.GetDB()
        }
        return &gormRepository{db: db}
}

func (r *gormRepository) Upsert(ctx context.Context, rt *Rating) (bool, int, error) {
        // Use Unscoped to also find soft-deleted rows — without it, a
        // soft-deleted rating would cause a unique-constraint violation on
        // re-insert.
        var existing Rating
        err := r.db.WithContext(ctx).Unscoped().
                Where("user_id = ? AND book_id = ?", rt.UserID, rt.BookID).
                First(&existing).Error
        if err == nil {
                prevScore := existing.Score
                wasDeleted := existing.DeletedAt.Valid
                // Update score.
                existing.Score = rt.Score
                // If the row was soft-deleted, restore it by clearing DeletedAt.
                if wasDeleted {
                        existing.DeletedAt = gorm.DeletedAt{}
                }
                if err := r.db.WithContext(ctx).Unscoped().Save(&existing).Error; err != nil {
                        return false, 0, err
                }
                // If the row was soft-deleted this is effectively a new rating
                // from the caller's perspective (denormalized count needs +1).
                return wasDeleted, prevScore, nil
        }
        if !errors.Is(err, gorm.ErrRecordNotFound) {
                return false, 0, err
        }
        // Insert new.
        if err := r.db.WithContext(ctx).Create(rt).Error; err != nil {
                // Race: concurrent insert hit the unique index. Re-fetch + update.
                if isDuplicateKeyErr(err) {
                        return r.Upsert(ctx, rt)
                }
                return false, 0, err
        }
        return true, 0, nil
}

func (r *gormRepository) FindByUserAndBook(ctx context.Context, userID, bookID string) (*Rating, error) {
        var rt Rating
        if err := r.db.WithContext(ctx).
                Where("user_id = ? AND book_id = ?", userID, bookID).
                First(&rt).Error; err != nil {
                if errors.Is(err, gorm.ErrRecordNotFound) {
                        return nil, utils.ErrNotFound
                }
                return nil, err
        }
        return &rt, nil
}

func (r *gormRepository) StatsByBook(ctx context.Context, bookID string) (int64, int64, error) {
        var stats struct {
                Count int64
                Sum   int64
        }
        if err := r.db.WithContext(ctx).Model(&Rating{}).
                Where("book_id = ?", bookID).
                Select("COUNT(*) as count, COALESCE(SUM(score), 0) as sum").
                Scan(&stats).Error; err != nil {
                return 0, 0, err
        }
        return stats.Count, stats.Sum, nil
}

func (r *gormRepository) DeleteByUserAndBook(ctx context.Context, userID, bookID string) (bool, int, error) {
        var existing Rating
        err := r.db.WithContext(ctx).
                Where("user_id = ? AND book_id = ?", userID, bookID).
                First(&existing).Error
        if err != nil {
                if errors.Is(err, gorm.ErrRecordNotFound) {
                        return false, 0, nil
                }
                return false, 0, err
        }
        prevScore := existing.Score
        if err := r.db.WithContext(ctx).Delete(&existing).Error; err != nil {
                return false, 0, err
        }
        return true, prevScore, nil
}

func (r *gormRepository) DeleteAllForUser(ctx context.Context, userID string) ([]BookScore, error) {
        // Fetch affected (bookID, score) pairs before deleting so the caller can
        // adjust the denormalized sums.
        var pairs []BookScore
        if err := r.db.WithContext(ctx).Model(&Rating{}).
                Where("user_id = ?", userID).
                Select("book_id as book_id, score as score").
                Scan(&pairs).Error; err != nil {
                return nil, err
        }
        if err := r.db.WithContext(ctx).Where("user_id = ?", userID).Delete(&Rating{}).Error; err != nil {
                return nil, err
        }
        return pairs, nil
}

func (r *gormRepository) DeleteAllForBook(ctx context.Context, bookID string) error {
        return r.db.WithContext(ctx).Where("book_id = ?", bookID).Delete(&Rating{}).Error
}

// isDuplicateKeyErr reports whether err is a unique-constraint violation.
func isDuplicateKeyErr(err error) bool {
        if err == nil {
                return false
        }
        if errors.Is(err, gorm.ErrDuplicatedKey) {
                return true
        }
        msg := err.Error()
        return strings.Contains(msg, "UNIQUE constraint failed") ||
                strings.Contains(msg, "Duplicate entry") ||
                strings.Contains(msg, "duplicate key value")
}
