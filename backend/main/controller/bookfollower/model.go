// Package bookfollower — model.go defines the GORM model for the
// book_follower join table. A row represents a one-way "user follows
// book" relationship: the user wants to track the book (e.g. be notified
// of new chapters). Unfollow is a hard delete (no soft-delete column),
// mirroring the user-to-user follower package so that re-follows start
// fresh and the unique index on (user_id, book_id) can be re-asserted
// without DeletedAt interference.
//
// The model self-registers with the database package via init() so
// AutoMigrate picks it up when database.Connect runs. The wiring agent
// blank-imports this package (typically via main/app) to trigger the
// init().
package bookfollower

import (
	"time"

	"github.com/google/uuid"
	"github.com/writwhit/backend/main/database"
	"gorm.io/gorm"
)

// BookFollow is the GORM model for the book_follower table. UserID
// references users.id; BookID references books.id. The composite unique
// index on (UserID, BookID) prevents duplicate follows at the DB layer.
//
// There is intentionally NO DeletedAt column: unfollow is a hard delete,
// matching the convention used by the follower (user-to-user) package.
// UpdatedAt is included so future schema changes that need to track
// follow-state transitions (e.g. mute / notify-off flags) have a place
// to stamp the last-mutation time without a follow-up migration.
type BookFollow struct {
	ID        string    `gorm:"primaryKey;type:text" json:"id"`
	UserID    string    `gorm:"size:36;not null;uniqueIndex:idx_book_follower_user_book,priority:1;index" json:"user_id"`
	BookID    string    `gorm:"size:36;not null;uniqueIndex:idx_book_follower_user_book,priority:2;index" json:"book_id"`
	CreatedAt time.Time `json:"created_at"`
	UpdatedAt time.Time `json:"updated_at"`
}

// TableName returns the book_follower table name (singular, as requested
// by the project convention — the user explicitly asked for the table to
// be named "book_follower" rather than gorm's default pluralised
// "book_follows").
func (BookFollow) TableName() string { return "book_followers" }

// BeforeCreate is a gorm hook that runs before INSERT. It seeds the
// primary key with a fresh UUID when the caller hasn't supplied one.
func (f *BookFollow) BeforeCreate(tx *gorm.DB) error {
	if f.ID == "" {
		f.ID = uuid.NewString()
	}
	return nil
}

// init registers the BookFollow model with the database package so
// AutoMigrate picks it up. Idempotent (RegisterModels appends to a slice
// guarded by a mutex) so there's no risk of double-registration.
func init() {
	database.RegisterModels(&BookFollow{})
}
