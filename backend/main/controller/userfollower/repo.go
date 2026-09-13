// Package follower — repo.go implements the repository pattern for the
// Follow join table. ListFollowers and ListFollowing join against the
// users table and return []user.User, so this package imports
// controller/user. The dependency is one-way (user does not import
// follower) so there is no cycle.
package follower

import (
        "context"
        "errors"
        "strings"

        "github.com/writwhit/backend/main/controller/user"
        "github.com/writwhit/backend/main/database"
        "github.com/writwhit/backend/main/utils"
        "gorm.io/gorm"
)

// Repository is the persistence contract for the Follow aggregate.
type Repository interface {
        // Follow inserts a (followerID, followeeID) row. Returns
        // utils.ErrConflict when the relationship already exists.
        Follow(ctx context.Context, followerID, followeeID string) error
        // Unfollow deletes the (followerID, followeeID) row. Idempotent.
        Unfollow(ctx context.Context, followerID, followeeID string) error
        // IsFollowing reports whether followerID follows followeeID.
        IsFollowing(ctx context.Context, followerID, followeeID string) (bool, error)
        // ListFollowers returns the users following userID, paginated.
        ListFollowers(ctx context.Context, userID string, page, pageSize int) ([]user.User, int64, error)
        // ListFollowing returns the users that userID follows, paginated.
        ListFollowing(ctx context.Context, userID string, page, pageSize int) ([]user.User, int64, error)
        // CountFollowers returns the number of users following userID.
        CountFollowers(ctx context.Context, userID string) (int64, error)
        // CountFollowing returns the number of users that userID follows.
        CountFollowing(ctx context.Context, userID string) (int64, error)
        // UnfollowAll removes every relationship (in either direction) for
        // userID. Called by the user service on account deletion to keep the
        // follow graph consistent.
        UnfollowAll(ctx context.Context, userID string) error
}

// gormRepository is the production Repository.
type gormRepository struct {
        db *gorm.DB
}

// NewRepository builds a gormRepository. db may be nil.
func NewRepository(db *gorm.DB) Repository {
        if db == nil {
                db = database.GetDB()
        }
        return &gormRepository{db: db}
}

// Follow inserts a Follow row. The unique index on (FollowerID, FolloweeID)
// prevents duplicates; the resulting error is translated to ErrConflict.
func (r *gormRepository) Follow(ctx context.Context, followerID, followeeID string) error {
        f := &Follow{FollowerID: followerID, FolloweeID: followeeID}
        if err := r.db.WithContext(ctx).Create(f).Error; err != nil {
                if isDuplicateKeyErr(err) {
                        return utils.ErrConflict
                }
                return err
        }
        return nil
}

// Unfollow deletes the matching row. Idempotent — a missing row is not an
// error (the desired state is "not following").
func (r *gormRepository) Unfollow(ctx context.Context, followerID, followeeID string) error {
        return r.db.WithContext(ctx).
                Where("follower_id = ? AND followee_id = ?", followerID, followeeID).
                Delete(&Follow{}).Error
}

// IsFollowing reports whether the (followerID, followeeID) row exists.
func (r *gormRepository) IsFollowing(ctx context.Context, followerID, followeeID string) (bool, error) {
        var n int64
        if err := r.db.WithContext(ctx).Model(&Follow{}).
                Where("follower_id = ? AND followee_id = ?", followerID, followeeID).
                Count(&n).Error; err != nil {
                return false, err
        }
        return n > 0, nil
}

// ListFollowers returns users following userID, paginated. Joins the
// follows table (followee_id = userID) against the users table. The
// deleted_at IS NULL clause is added manually because Table("users")
// doesn't trigger gorm's automatic soft-delete filtering (Model(&User{})
// would, but we want to keep the join-driven query plan).
func (r *gormRepository) ListFollowers(ctx context.Context, userID string, page, pageSize int) ([]user.User, int64, error) {
        page, pageSize = clampPaging(page, pageSize)
        var total int64
        if err := r.db.WithContext(ctx).Model(&Follow{}).Where("followee_id = ?", userID).Count(&total).Error; err != nil {
                return nil, 0, err
        }
        var users []user.User
        offset := (page - 1) * pageSize
        err := r.db.WithContext(ctx).
                Table("users").
		Joins("JOIN user_followers ON user_followers.follower_id = users.id").
		Where("user_followers.followee_id = ? AND users.deleted_at IS NULL", userID).
		Order("user_followers.created_at DESC").
                Offset(offset).Limit(pageSize).
                Find(&users).Error
        if err != nil {
                return nil, 0, err
        }
        return users, total, nil
}

// ListFollowing returns users that userID follows, paginated. Joins the
// follows table (follower_id = userID) against the users table. Same
// deleted_at IS NULL caveat as ListFollowers.
func (r *gormRepository) ListFollowing(ctx context.Context, userID string, page, pageSize int) ([]user.User, int64, error) {
        page, pageSize = clampPaging(page, pageSize)
        var total int64
        if err := r.db.WithContext(ctx).Model(&Follow{}).Where("follower_id = ?", userID).Count(&total).Error; err != nil {
                return nil, 0, err
        }
        var users []user.User
        offset := (page - 1) * pageSize
        err := r.db.WithContext(ctx).
                Table("users").
                Joins("JOIN user_followers ON user_followers.followee_id = users.id").
                Where("user_followers.follower_id = ? AND users.deleted_at IS NULL", userID).
                Order("user_followers.created_at DESC").
                Offset(offset).Limit(pageSize).
                Find(&users).Error
        if err != nil {
                return nil, 0, err
        }
        return users, total, nil
}

// CountFollowers returns the count of users following userID.
func (r *gormRepository) CountFollowers(ctx context.Context, userID string) (int64, error) {
        var n int64
        if err := r.db.WithContext(ctx).Model(&Follow{}).Where("followee_id = ?", userID).Count(&n).Error; err != nil {
                return 0, err
        }
        return n, nil
}

// CountFollowing returns the count of users that userID follows.
func (r *gormRepository) CountFollowing(ctx context.Context, userID string) (int64, error) {
        var n int64
        if err := r.db.WithContext(ctx).Model(&Follow{}).Where("follower_id = ?", userID).Count(&n).Error; err != nil {
                return 0, err
        }
        return n, nil
}

// UnfollowAll removes every follow relationship (in either direction) for
// userID. Used on account deletion to keep the follow graph consistent.
func (r *gormRepository) UnfollowAll(ctx context.Context, userID string) error {
        return r.db.WithContext(ctx).
                Where("follower_id = ? OR followee_id = ?", userID, userID).
                Delete(&Follow{}).Error
}

// isDuplicateKeyErr returns true if err is a unique-constraint violation.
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

// clampPaging normalises page / pageSize.
func clampPaging(page, pageSize int) (int, int) {
        if page < 1 {
                page = 1
        }
        if pageSize < 1 {
                pageSize = defaultPageSize
        }
        if pageSize > maxPageSize {
                pageSize = maxPageSize
        }
        return page, pageSize
}

const (
        defaultPageSize = 20
        maxPageSize     = 100
)
