// Package affinity owns the IMPLICIT preference tracking: as users interact
// with books (like, bookmark, rate, read), their tag/category affinity is
// accumulated into the user_tag_affinity + user_category_affinity tables.
package affinity

import (
	"time"

	"github.com/writwhit/backend/main/database"
	"gorm.io/gorm"
)

// UserTagAffinity accumulates a user's implicit preference for a tag.
// Composite PK (user_id, tag_id) enables fast per-user lookups + atomic
// upserts (UPDATE ... SET affinity = affinity + ? on conflict).
type UserTagAffinity struct {
	UserID    string    `gorm:"size:36;primaryKey;type:text" json:"user_id"`
	TagID     string    `gorm:"size:36;primaryKey;type:text" json:"tag_id"`
	Affinity  float64   `gorm:"default:0" json:"affinity"`
	UpdatedAt time.Time `json:"updated_at"`
}

func (UserTagAffinity) TableName() string { return "user_tag_affinity" }

func (u *UserTagAffinity) BeforeCreate(_ *gorm.DB) error { return nil }

// UserCategoryAffinity is the category equivalent.
type UserCategoryAffinity struct {
	UserID     string    `gorm:"size:36;primaryKey;type:text" json:"user_id"`
	CategoryID string    `gorm:"size:36;primaryKey;type:text" json:"category_id"`
	Affinity   float64   `gorm:"default:0" json:"affinity"`
	UpdatedAt  time.Time `json:"updated_at"`
}

func (UserCategoryAffinity) TableName() string { return "user_category_affinity" }

func (u *UserCategoryAffinity) BeforeCreate(_ *gorm.DB) error { return nil }

func init() {
	database.RegisterModels(&UserTagAffinity{}, &UserCategoryAffinity{})
}
