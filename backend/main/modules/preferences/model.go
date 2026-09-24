// Package preferences owns the user preference storage + the "Top Picks For
// You" recommendation endpoint (Phase A: explicit preferences only).
package preferences

import (
	"time"

	"github.com/writwhit/backend/main/database"
	"gorm.io/gorm"
)

// UserPreferredTag is the explicit user→tag preference. Composite PK on
// (user_id, tag_id) prevents duplicates + enables fast per-user lookups.
type UserPreferredTag struct {
	UserID    string    `gorm:"size:36;primaryKey;type:text" json:"user_id"`
	TagID     string    `gorm:"size:36;primaryKey;type:text" json:"tag_id"`
	CreatedAt time.Time `json:"created_at"`
}

func (UserPreferredTag) TableName() string { return "user_preferred_tags" }

func (u *UserPreferredTag) BeforeCreate(_ *gorm.DB) error { return nil }

// UserPreferredCategory is the explicit user→category preference.
type UserPreferredCategory struct {
	UserID     string    `gorm:"size:36;primaryKey;type:text" json:"user_id"`
	CategoryID string    `gorm:"size:36;primaryKey;type:text" json:"category_id"`
	CreatedAt  time.Time `json:"created_at"`
}

func (UserPreferredCategory) TableName() string { return "user_preferred_categories" }

func (u *UserPreferredCategory) BeforeCreate(_ *gorm.DB) error { return nil }

func init() {
	database.RegisterModels(&UserPreferredTag{}, &UserPreferredCategory{})
}
