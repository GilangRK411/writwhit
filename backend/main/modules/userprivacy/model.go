// Package userprivacy — model.go defines the GORM model for the user_privacy
// table, which stores per-user privacy settings for the 2-tier (public /
// private) visibility system.
//
// Design: each hideable dimension is a boolean column named
// "<field>_private". When true, that field is hidden from non-owner viewers
// (the owner always sees their own full data). A false value means the field
// is public (visible to everyone, including anonymous viewers).
//
// Defaults (chosen for safety + platform liveliness):
//   - birth_date_private = true   (PII — most sensitive, default hidden)
//   - all others          = false  (public by default for social discovery;
//     users tighten via PATCH /users/me/privacy as desired)
package userprivacy

import (
	"time"

	"github.com/google/uuid"
	"github.com/writwhit/backend/main/database"
	"gorm.io/gorm"
)

// UserPrivacy is the GORM model for the user_privacy table. One row per user.
type UserPrivacy struct {
	UserID                string `gorm:"primaryKey;type:text" json:"user_id"`
	BirthDatePrivate      bool   `gorm:"default:true;not null" json:"birth_date_private"`
	LocationPrivate       bool   `gorm:"default:false;not null" json:"location_private"`
	WebsitePrivate        bool   `gorm:"default:false;not null" json:"website_private"`
	BioPrivate            bool   `gorm:"default:false;not null" json:"bio_private"`
	DescriptionPrivate    bool   `gorm:"default:false;not null" json:"description_private"`
	FollowersCountPrivate bool   `gorm:"default:false;not null" json:"followers_count_private"`
	FollowersListPrivate  bool   `gorm:"default:false;not null" json:"followers_list_private"`
	FollowingCountPrivate bool   `gorm:"default:false;not null" json:"following_count_private"`
	FollowingListPrivate  bool   `gorm:"default:false;not null" json:"following_list_private"`
	AdultContentEnabled bool      `gorm:"default:false;not null" json:"adult_content_enabled"`
	CreatedAt           time.Time `json:"created_at"`
	UpdatedAt           time.Time `json:"updated_at"`
}

// TableName returns the user_privacy table name.
func (UserPrivacy) TableName() string { return "user_privacy" }

// BeforeCreate seeds the primary key (user_id) — normally the caller sets it
// from the user's id, but this guard tolerates a bare UserPrivacy{} construction.
func (u *UserPrivacy) BeforeCreate(_ *gorm.DB) error {
	if u.UserID == "" {
		u.UserID = uuid.NewString()
	}
	return nil
}

// init registers the UserPrivacy model with the database package so
// AutoMigrate picks it up when database.Connect runs. Idempotent.
func init() {
	database.RegisterModels(&UserPrivacy{})
}
