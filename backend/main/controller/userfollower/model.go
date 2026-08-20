// Package follower — model.go defines the GORM model for the Follow join
// table. A row represents a one-way "follower follows followee"
// relationship. Unfollow is a hard delete (no soft-delete column) so that
// re-follows start fresh and the unique index on (FollowerID, FolloweeID)
// can be re-asserted without DeletedAt interference.
//
// The model self-registers with the database package via init().
package follower

import (
	"time"

	"github.com/google/uuid"
	"github.com/writwhit/backend/main/database"
	"gorm.io/gorm"
)

// Follow is the GORM model for the follows table. FollowerID and
// FolloweeID reference users.id. The composite unique index on
// (FollowerID, FolloweeID) prevents duplicate follows at the DB layer.
type Follow struct {
	ID         string    `gorm:"primaryKey;type:text" json:"id"`
	FollowerID string    `gorm:"size:36;not null;uniqueIndex:idx_follower_followee,priority:1" json:"follower_id"`
	FolloweeID string    `gorm:"size:36;not null;uniqueIndex:idx_follower_followee,priority:2" json:"followee_id"`
	CreatedAt  time.Time `json:"created_at"`
}

// TableName returns the follows table name.
func (Follow) TableName() string { return "user_followers" }

// BeforeCreate seeds the primary key.
func (f *Follow) BeforeCreate(tx *gorm.DB) error {
	if f.ID == "" {
		f.ID = uuid.NewString()
	}
	return nil
}

// IsSelfFollow reports whether the follower and followee are the same user.
// The service rejects self-follows with utils.ErrBadRequest — this method
// exists as a defensive check at the model layer for callers that bypass
// the service.
func (f *Follow) IsSelfFollow() bool {
	return f.FollowerID != "" && f.FollowerID == f.FolloweeID
}

// init registers the Follow model with the database package.
func init() {
	database.RegisterModels(&Follow{})
}
